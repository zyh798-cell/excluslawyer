"""API 路由：/api/ask /api/retrieve /api/verify /api/feedback /api/health。

BYOK 模式下前端只调 /api/retrieve + /api/verify，
LLM 由前端直连服务商——API Key 绝不经过本后端。
"""

import json
import time
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request, UploadFile

from app.config import settings
from app.core.security import scan_untrusted
from app.models.schemas import (
    AskRequest,
    AskResponse,
    CalcRequest,
    CalcResponse,
    CaseSearchRequest,
    CaseSearchResponse,
    CaseSummary,
    CompareRequest,
    CompareResponse,
    ConsultGraphRequest,
    ConsultGraphResponse,
    ContractScanRequest,
    ContractScanResponse,
    EvidenceLinkRequest,
    EvidenceLinkResponse,
    FactBoard,
    FactBoardRequest,
    FactTransitionRequest,
    FactTransitionResponse,
    FeedbackRequest,
    KgQueryResponse,
    NliResult,
    OpinionRequest,
    OpinionResponse,
    QuestionnaireDefinition,
    QuestionnaireSummaryRequest,
    QuestionnaireSubmitRequest,
    QuestionnaireSubmitResponse,
    RetrieveRequest,
    RetrieveResponse,
    RouteGuidance,
    RouteGuidanceRequest,
    StatuteTimeline,
    TrialSession,
    TrialStartRequest,
    TrialTurnRequest,
    VerifyRequest,
)

router = APIRouter(prefix="/api")


@router.get("/health")
def health(request: Request) -> dict:
    """健康检查。

    ``vector_backend`` 标明实际向量库后端（milvus / numpy）——
    Milvus 初始化失败时应用会降级 Numpy，但**降级必须对调用方可见**，
    否则「仍返 200」会掩盖检索质量的断崖式下降。
    """
    store = request.app.state.retriever.store
    payload = {
        "status": "ok",
        "vector_count": store.count(),
        "embedder": type(request.app.state.retriever.embedder).__name__,
        "vector_backend": getattr(store, "backend", "unknown"),
    }
    degraded = getattr(store, "degraded_reason", None)
    if degraded:
        payload["vector_backend_degraded"] = True
        payload["vector_backend_degraded_reason"] = degraded
    return payload


@router.post("/ask", response_model=AskResponse)
def ask(req: AskRequest, request: Request) -> AskResponse:
    svc = request.app.state.ask_service
    try:
        return svc.ask(
            question=req.question,
            jurisdiction=req.jurisdiction,
            language=req.language,
            top_k=min(req.top_k, 20),
            adversarial=req.adversarial,
        )
    except ValueError as exc:
        # 注入检测 / 拒答机制 → 400
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/retrieve", response_model=RetrieveResponse)
def retrieve(req: RetrieveRequest, request: Request) -> RetrieveResponse:
    """BYOK 流程第一步：只检索，不生成。前端拿 context_pack 自己调 LLM。"""
    scan = scan_untrusted(req.question)
    if not scan.safe:
        raise HTTPException(status_code=400, detail=scan.detail)
    svc = request.app.state.ask_service
    return svc.retrieve(req.question, req.jurisdiction, req.language, min(req.top_k, 20))


@router.post("/verify", response_model=NliResult)
def verify(req: VerifyRequest, request: Request) -> NliResult:
    """BYOK 流程第二步：前端生成完答案后回来做结论-依据一致性校验。"""
    svc = request.app.state.ask_service
    return svc.verify(req)


@router.post("/structure-facts")
def structure_facts_endpoint(req: dict) -> dict:
    """P0-2：案情叙述 → 四类事实 + 时间线卡片。"""
    narrative = str(req.get("narrative", "")).strip()
    if not narrative:
        raise HTTPException(status_code=400, detail="narrative 不能为空")
    scan = scan_untrusted(narrative)
    if not scan.safe:
        raise HTTPException(status_code=400, detail=scan.detail)
    from app.services.facts_service import structure_facts

    return structure_facts(narrative).model_dump()


@router.post("/opinion", response_model=OpinionResponse)
def opinion(req: OpinionRequest, request: Request) -> OpinionResponse:
    """P0-3：案情/事实集合 → 事实结构化 + 法条检索 + 五段式法律意见书。

    入参可选其一：narrative（会话案情）或 fact_set（案件事实集合）。
    输出 sections（五段纯文本）+ document（五段结构化，含结论-引用逐条对应、
    引用完整性校验、演示/服务端生成标注）。
    """
    narrative = (req.narrative or "").strip()
    if narrative:
        scan = scan_untrusted(narrative)
        if not scan.safe:
            raise HTTPException(status_code=400, detail=scan.detail)
    from app.services.opinion_service import OpinionService

    svc = OpinionService(request.app.state.retriever)
    return svc.build(req)


# ============ P2-13 案件事实板（四分区 + 状态流转，后端无状态校验） ============


@router.post("/facts/board", response_model=FactBoard)
def facts_board(req: FactBoardRequest) -> FactBoard:
    """案情/事实集合 → 四分区案件事实板（当事人关系/时间线/争议焦点/证据矩阵）。

    复用 structure_facts 规则抽取（确定性，无 LLM）；板数据由前端持有，
    案情不落服务端存储；演示抽取以 demo_note 标注。
    """
    narrative = (req.narrative or "").strip()
    if narrative:
        scan = scan_untrusted(narrative)
        if not scan.safe:
            raise HTTPException(status_code=400, detail=scan.detail)
    from app.services.facts_board_service import build_fact_board

    try:
        return build_fact_board(
            narrative=narrative or None,
            fact_set=req.fact_set,
            jurisdiction=req.jurisdiction,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/facts/transition", response_model=FactTransitionResponse)
def facts_transition(req: FactTransitionRequest) -> FactTransitionResponse:
    """单条事实状态流转（confirm/retract）。

    校验：目标存在；confirm 必填依据（基于哪条陈述或证据）；重复确认/撤回
    非 confirmed 均拒绝。假设/待核实事实进入 confirmed 的唯一路径即本接口。
    """
    from app.services.facts_board_service import transition_fact

    try:
        board, log = transition_fact(
            req.board,
            req.target_id,
            req.action,
            basis=req.basis,
            actor=req.actor,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return FactTransitionResponse(board=board, log=log)


@router.post("/facts/evidence-link", response_model=EvidenceLinkResponse)
def facts_evidence_link(req: EvidenceLinkRequest) -> EvidenceLinkResponse:
    """证据关联更新：证据 ↔ 事实节点 / 争议焦点绑定（双向同步 + 存在性校验）。

    不触碰事实状态——confirmed 只能经 /facts/transition 产生。
    """
    from app.services.facts_board_service import link_evidence

    try:
        board = link_evidence(
            req.board,
            req.evidence_id,
            proves_event_ids=req.proves_event_ids,
            focus_ids=req.focus_ids,
            status=req.status,
            direction=req.direction,
            notes=req.notes,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return EvidenceLinkResponse(board=board)


# ============ 场景问卷后端接通（定义 / 提交校验 / 摘要聚合，后端无状态） ============


@router.post("/questionnaire/definition", response_model=QuestionnaireDefinition)
def questionnaire_definition(
    scenario_id: str, jurisdiction: str = "CN"
) -> QuestionnaireDefinition:
    """按 场景×法域 返回问卷定义（步骤/题型/选项/校验规则/必填）。

    CN/JP/KR 共用 base 定义（中性文案），SG 走普通法 overlay 差异层。
    未知场景 / 该法域未开放的场景组合 → 404。
    """
    from app.services.questionnaire_defs import get_definition

    try:
        return get_definition(scenario_id, jurisdiction)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/questionnaire/submit", response_model=QuestionnaireSubmitResponse)
def questionnaire_submit(req: QuestionnaireSubmitRequest) -> QuestionnaireSubmitResponse:
    """回答提交（单步或整卷）。

    - 自由文本先过注入扫描（命中 → 400）；
    - 字段级校验（必填缺失/选项不合法/文本超长/日期非法/当事人字段不完整/未知步骤）
      → 422，response body 携带 issues（指明哪一步哪一项）；
    - submit_all=True 且校验通过 → response.summary 为聚合摘要
      （narrative + fact_set + fact_board 投影 + 待核实项）。
    后端无状态：进度/已答由前端持有，案情不落服务端存储。
    """
    from app.services import questionnaire_service

    try:
        injection = questionnaire_service.scan_submit_texts(req)
        if injection:
            raise HTTPException(status_code=400, detail=injection)
        resp, issues = questionnaire_service.validate_submit(req)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    if issues:
        resp = resp.model_copy(update={"issues": issues})
        raise HTTPException(
            status_code=422,
            detail={
                "issues": [i.model_dump() for i in issues],
                "message": "问卷字段级校验未通过：请按提示补全或修正下列项",
            },
        ) from None
    return resp


@router.post("/questionnaire/summary", response_model=CaseSummary)
def questionnaire_summary(req: QuestionnaireSummaryRequest) -> CaseSummary:
    """案情摘要生成（独立入口）：基于已答输出 narrative / fact_set / 待核实项。

    缺项不阻断（进 to_verify_items / missing_items，不脑补）；
    输出可投影到事实板与意见书（fact_set / fact_board 入口），与既有事实分层口径对齐。
    """
    from app.services import questionnaire_service

    try:
        injection = questionnaire_service.scan_summary_texts(req)
        if injection:
            raise HTTPException(status_code=400, detail=injection)
        return questionnaire_service.build_summary(req)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ============ 程序路径指引（P0 普通人友好层：协商/调解/仲裁/诉讼） ============


@router.post("/proceeding/routes", response_model=RouteGuidance)
def proceeding_routes(req: RouteGuidanceRequest, request: Request) -> RouteGuidance:
    """程序路径指引：场景/法域 + fact_set 或 fact_board（至少一，board 优先）→ RouteGuidance。

    - 推荐只基于已确认事实（confirmed）；pending/to_verify 仅作待核实线索；
    - 劳动争议等法定前置程序必须标注前置要求（仲裁前置），不得跳过直接建议诉讼；
    - 时效/期限结论挂现行有效官源法条（Retriever 检索，白名单四法域），检索不到 →
      LimitationPeriod.verified=False + 路径 needs_verify，不编造期限；
    - 区分可自行协商调解与需执业资质的代理辩护；不预测胜诉/败诉。
    后端无状态：事实板/事实集由前端持有、请求整体传入，案情不落服务端存储。
    错误码：注入命中 400；未知场景/法域 404；fact 来源缺失 422（Pydantic 校验器）。
    """
    from app.services import proceeding_service
    from app.services.proceeding_service import ProceedingService

    injection = proceeding_service.scan_route_texts(req)
    if injection:
        raise HTTPException(status_code=400, detail=injection)
    svc = ProceedingService(request.app.state.retriever)
    try:
        return svc.build(req)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


# ============ P1 ============


@router.post("/contract/scan", response_model=ContractScanResponse)
def contract_scan(req: ContractScanRequest, request: Request) -> ContractScanResponse:
    """P1-5：合同文本/PDF → 逐条红黄绿风险标注 + 法条引用 + 修改建议。"""
    import base64

    text = req.text.strip()
    if not text and req.pdf_base64:
        from app.services.contract_service import extract_text_from_pdf

        try:
            text = extract_text_from_pdf(base64.b64decode(req.pdf_base64))
        except RuntimeError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not text:
        raise HTTPException(status_code=400, detail="请提供合同文本（text）或 PDF（pdf_base64）")

    from app.services.contract_service import ContractScanService

    svc = ContractScanService(request.app.state.retriever)
    return svc.scan(text)


@router.post("/cases/search", response_model=CaseSearchResponse)
def cases_search(req: CaseSearchRequest) -> CaseSearchResponse:
    """P1-6：要素匹配类案 → 裁判结果分布 + 支持率。"""
    from app.services.cases_service import CaseSearchService

    svc = CaseSearchService()
    return svc.search(req)


@router.get("/statute/{statute_id}", response_model=StatuteTimeline)
def statute_timeline(statute_id: str, request: Request) -> StatuteTimeline:
    """P1-7：法条时效追踪 → 版本沿革 + 修订 diff + 引用建议。"""
    from app.rag.vector_store import payload_to_dict
    from app.services.statute_service import build_statute_timeline

    payload = request.app.state.retriever.store.get(statute_id)
    if payload is None:
        raise HTTPException(status_code=404, detail=f"未找到法条 {statute_id}")
    return build_statute_timeline(statute_id, payload_to_dict(payload))


@router.post("/multimodal/analyze")
async def multimodal_analyze(file: UploadFile, request: Request) -> dict:
    """P1-8：拍照/截图 → OCR → 自动路由到对应分析流程。

    只接受位图图片（415），并分块读取累计体积，超限即 413 —— 不用无参 `await file.read()`
    一次性把整个上传读进内存（大文件会先吃满内存再判断，等于没有上限）。
    """
    content_type = (file.content_type or "").lower()
    if content_type not in settings.allowed_image_types:
        raise HTTPException(
            status_code=415,
            detail=(
                f"不支持的文件类型：{content_type or '未知'}。"
                f"仅支持 {', '.join(settings.allowed_image_types)}"
            ),
        )

    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = await file.read(512 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > settings.max_upload_bytes:
            limit_mb = settings.max_upload_bytes // (1024 * 1024)
            raise HTTPException(
                status_code=413,
                detail=f"上传文件过大：单张图片上限 {limit_mb} MB",
            )
        chunks.append(chunk)

    from app.services.contract_service import ContractScanService
    from app.services.multimodal_service import MultimodalService

    svc = MultimodalService(ContractScanService(request.app.state.retriever))
    return svc.analyze(b"".join(chunks))


# ============ P2 ============


@router.post("/trial/start", response_model=TrialSession)
def trial_start(req: TrialStartRequest, request: Request) -> TrialSession:
    """P2-9：开庭（法官归纳焦点 + 对方律师开场）。"""
    scan = scan_untrusted(req.case_description)
    if not scan.safe:
        raise HTTPException(status_code=400, detail=scan.detail)
    from app.services.trial_service import TrialService

    return TrialService(request.app.state.retriever).start(req)


@router.post("/trial/turn", response_model=TrialSession)
def trial_turn(req: TrialTurnRequest, request: Request) -> TrialSession:
    """P2-9：用户发言 → 对方反驳 → 法官评析（3 轮后模拟判决）。"""
    from app.services.trial_service import TrialService

    try:
        return TrialService(request.app.state.retriever).turn(req)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/kg/query", response_model=KgQueryResponse)
def kg_query(req: dict) -> KgQueryResponse:
    """P2-10：法律知识图谱多跳问答。"""
    question = str(req.get("question", "")).strip()
    if not question:
        raise HTTPException(status_code=400, detail="question 不能为空")
    from app.services.kg_service import KgService

    return KgService().query(question)


@router.get("/kg/stats")
def kg_stats() -> dict:
    """图谱观测：后端类型、节点/边规模、类型分布。"""
    from app.services.kg_service import get_default_graph

    return get_default_graph().stats()


@router.post("/calculator/calculate", response_model=CalcResponse)
def calculator_calculate(req: CalcRequest) -> CalcResponse:
    """P2-11：赔偿计算器（透明公式 + 法条依据）。"""
    from app.services.calculator_service import CalculatorService

    return CalculatorService().calculate(req)


@router.post("/compare", response_model=CompareResponse)
def compare(req: CompareRequest) -> CompareResponse:
    """P2-12：多法域规则并列对比。"""
    from app.services.compare_service import CompareService

    return CompareService().compare(req)


def _rotate_feedback_file(path: Path) -> None:
    """轮转：feedback.jsonl → .1 → .2 → .3（保留 3 个备份，超出删最旧）。"""
    if path.exists():
        oldest = path.with_name(path.name + ".3")
        if oldest.exists():
            oldest.unlink()
        for i in (2, 1):
            src = path.with_name(path.name + f".{i}")
            if src.exists():
                src.replace(path.with_name(path.name + f".{i + 1}"))
        path.replace(path.with_name(path.name + ".1"))


@router.post("/feedback")
def feedback(req: FeedbackRequest, request: Request) -> dict:
    """用户反馈闭环：'有误'/'引用过时' 样本落盘，自动进入 Golden Set 迭代。

    P0 加固：单条序列化后超 feedback_max_bytes 直接 413；文件超
    feedback_max_file_bytes 时先轮转再追加；响应不再回传服务器路径。
    """
    path: Path = settings.data_dir / "feedback.jsonl"
    path.parent.mkdir(parents=True, exist_ok=True)
    record = {"ts": time.time(), **req.model_dump()}
    payload = json.dumps(record, ensure_ascii=False) + "\n"
    size = len(payload.encode("utf-8"))
    if size > settings.feedback_max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"反馈内容过大：单条上限 {settings.feedback_max_bytes // 1024} KB",
        )
    if path.exists() and path.stat().st_size > settings.feedback_max_file_bytes:
        _rotate_feedback_file(path)
    with open(path, "a", encoding="utf-8") as f:
        f.write(payload)
    return {"ok": True}


@router.post("/consult/graph", response_model=ConsultGraphResponse)
def consult_graph(req: ConsultGraphRequest, request: Request) -> ConsultGraphResponse:
    """LangGraph 咨询状态机：intake→facts→retrieve→draft→nli[→human]→adversarial→finalize。

    - interrupt_on_degraded=True 且 NLI 降级时返回 interrupted=True，
      带 thread_id 再调本接口并传 resume_decision（approve/reject）恢复执行。
    - 用不存在的 thread_id 恢复 → 404（会话不存在），不再 500。
    """
    import uuid

    from langgraph.types import Command

    from app.graph.build import build_graph

    graph = getattr(request.app.state, "consult_graph", None)
    if graph is None:
        # 兜底：无 lifespan 场景（测试）现场编译（无 checkpointer 则不支持中断）
        graph = build_graph(request.app.state.retriever)
        request.app.state.consult_graph = graph

    thread_id = req.thread_id or f"consult-{uuid.uuid4().hex[:12]}"
    config = {"configurable": {"thread_id": thread_id}}

    if req.resume_decision:
        # 恢复执行要求已有会话（checkpoint）。thread_id 不存在时 state 里没有 question，
        # 节点会抛 MissingQuestionError（KeyError 子类）→ 下方统一转 404。
        payload = Command(resume=req.resume_decision)
    else:
        payload = {
            "question": req.question,
            "jurisdiction": req.jurisdiction,
            "language": req.language,
            "top_k": min(req.top_k, 20),
            "adversarial": req.adversarial,
            "interrupt_on_degraded": req.interrupt_on_degraded,
        }

    try:
        result = graph.invoke(payload, config)
    except KeyError as e:
        # 会话不存在 / 状态缺失：404 + detail=str（与既有 400/404 口径一致）
        raise HTTPException(status_code=404, detail=str(e)) from e
    except ValueError as e:  # 无 checkpointer 时 interrupt 会报错
        raise HTTPException(status_code=400, detail=str(e)) from e

    interrupted = "__interrupt__" in result
    facts = result.get("facts")
    nli = result.get("nli")
    return ConsultGraphResponse(
        status=result.get("status") or ("done" if not interrupted else "degraded"),
        answer=result.get("answer") or result.get("draft_answer") or "",
        citations=result.get("citations") or [],
        facts=facts,
        nli=nli,
        confidence=result.get("confidence") or 0.0,
        trace=result.get("trace") or [],
        adversarial_notes=result.get("adversarial_notes"),
        answer_mode=result.get("answer_mode"),
        interrupted=interrupted,
        thread_id=thread_id,
    )
