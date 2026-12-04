# -*- coding: utf-8 -*-
"""统一错误响应包装：让前端在 400/404/422 三类错误下都能拿到**非空**可读消息。

背景（三个缺陷的同一根因）
----------------------------
FastAPI 原生的请求校验失败（``RequestValidationError``）返回体是::

    {"detail": [{"type": ..., "loc": [...], "msg": ..., "input": ...}]}

即 ``detail`` 是**数组**。而前端两条解析路径期望的都是字符串/结构化对象：

- 通用 ``post()``（``frontend/src/lib/api.ts``）读 ``detail.detail ?? "请求失败 <status>"``，
  拿到数组后 ``new Error(array)`` → 消息退化成 ``[object Object]``（字段级 msg 全丢）；
- 问卷 ``submitScenarioAnswers()`` 读 ``detail?.detail?.issues ?? detail?.detail?.detail?.issues``，
  原生 422 的数组里没有 ``issues`` → 落到 ``[]`` → **空原因**（用户看不到任何提示）。

本模块提供统一口径：

============================  ==========================================
错误来源                       body 形态
============================  ==========================================
业务异常（400/404）            ``{"detail": "<可读字符串>"}``（既有口径，不变）
原生 Pydantic 422（通用端点）  ``{"detail": "<可读摘要>", "errors": [字段级明细]}``
原生 Pydantic 422（问卷提交）   ``{"detail": {"issues": [...], "message": "<摘要>"}, "errors": [...]}``
业务 422（问卷字段级校验）      ``{"detail": {"issues": [...], "message": "<摘要>"}}``
============================  ==========================================

两种 422 的 ``detail`` 形态不同，是为了**同时**满足前端两条既有解析路径：

- 通用端点走 ``post()`` → 需要 ``detail`` 是字符串；
- 问卷提交走专用解析（该路径按需求保持不动）→ 需要 ``detail.issues`` 非空。

因此 ``detail`` 永远是「有内容的字符串」或「带 issues/message 的对象」，不存在空消息。
"""

from __future__ import annotations

from typing import Any

from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

#: 问卷提交端点：前端走专用解析（detail.issues），需要 issues 非空。
QUESTIONNAIRE_SUBMIT_PATH = "/api/questionnaire/submit"

#: Pydantic 校验错误类型 → 中文原因短语（用于拼可读摘要）
_TYPE_REASON = {
    "missing": "缺少必填字段",
    "literal_error": "取值不在允许范围",
    "enum": "取值不在允许范围",
    "string_too_long": "超出长度限制",
    "string_too_short": "长度不足",
    "date_from_datetime_parsing": "日期格式无效",
    "date_parsing": "日期格式无效",
    "datetime_parsing": "日期时间格式无效",
    "int_parsing": "不是合法整数",
    "float_parsing": "不是合法数字",
    "bool_parsing": "不是合法布尔值",
    "json_invalid": "JSON 格式无效",
}

#: Pydantic 校验错误类型 → 问卷字段级 code（前端 QuestionnaireIssue.code 是封闭联合，
#: 这里只映射到既有取值，不新增码值，保证前端类型契约不被破坏）
_TYPE_TO_ISSUE_CODE = {
    "missing": "required",
    "literal_error": "invalid_option",
    "enum": "invalid_option",
    "string_too_long": "text_too_long",
    "date_from_datetime_parsing": "date_invalid",
    "date_parsing": "date_invalid",
    "datetime_parsing": "date_invalid",
}


def _field_path(loc: Any) -> str:
    """把 pydantic 的 loc 元组转成点路径字段名（去掉 body/query 前缀）。"""
    parts = [str(x) for x in (loc or ())]
    while parts and parts[0] in ("body", "query", "path"):
        parts = parts[1:]
    return ".".join(parts)


def _issue_code(error_type: str) -> str:
    return _TYPE_TO_ISSUE_CODE.get(error_type, "invalid_option")


def _issue_message(field: str, error: dict) -> str:
    """字段级消息：字段名 + 中文原因 + 原始 msg（保证非空）。"""
    reason = _TYPE_REASON.get(error.get("type", ""), "参数不合法")
    raw = str(error.get("msg") or "").strip()
    if error.get("type") == "missing":
        return f"{field or '请求体'}：{reason}"
    if raw:
        return f"{field or '请求体'}：{reason}（{raw}）"
    return f"{field or '请求体'}：{reason}"


def summarize_errors(errors: list[dict]) -> str:
    """把字段级错误汇总成一句可读摘要（非空）。"""
    if not errors:
        return "请求参数校验失败"
    chunks: list[str] = []
    for err in errors[:5]:
        field = _field_path(err.get("loc"))
        reason = _TYPE_REASON.get(err.get("type", ""), "参数不合法")
        raw = str(err.get("msg") or "").strip()
        if err.get("type") == "missing":
            chunks.append(f"{field or '请求体'} {reason}")
        elif raw and raw != reason:
            chunks.append(f"{field or '请求体'} {reason}（{raw}）")
        else:
            chunks.append(f"{field or '请求体'} {reason}")
    summary = "请求参数校验失败：" + "；".join(chunks)
    if len(errors) > 5:
        summary += f"；另有 {len(errors) - 5} 项校验错误"
    return summary


def build_issues(errors: list[dict]) -> list[dict]:
    """把原生校验错误转成问卷字段级 issues（前端 QuestionnaireIssue 形状）。

    step_id 为空串：这类错误发生在**请求体结构层**（如非法法域、缺 scenario_id），
    不属于某个具体步骤；前端按 step_id+field_id 定位步骤，定位不到时仍会展示 message。
    """
    issues: list[dict] = []
    for err in errors:
        field = _field_path(err.get("loc"))
        issues.append(
            {
                "step_id": "",
                "field_id": field,
                "code": _issue_code(str(err.get("type", ""))),
                "message": _issue_message(field, err),
            }
        )
    return issues


def validation_error_response(request: Request, exc: RequestValidationError) -> JSONResponse:
    """RequestValidationError → 统一错误体（保证 detail 非空、字段级信息可取）。"""
    errors = [
        {
            "type": str(e.get("type", "")),
            "loc": list(e.get("loc", []) or []),
            "msg": str(e.get("msg", "")),
            "field": _field_path(e.get("loc")),
        }
        for e in exc.errors()
    ]
    summary = summarize_errors(exc.errors())
    path = request.url.path

    if path == QUESTIONNAIRE_SUBMIT_PATH:
        issues = build_issues(exc.errors())
        # 兜底：原生错误理论非空，但若为空也必须给出可读原因（禁止空 issues）
        if not issues:
            issues = [
                {
                    "step_id": "",
                    "field_id": "",
                    "code": "invalid_option",
                    "message": summary,
                }
            ]
        return JSONResponse(
            status_code=422,
            content={
                "detail": {"issues": issues, "message": summary},
                "errors": errors,
            },
        )

    return JSONResponse(
        status_code=422,
        content={"detail": summary, "errors": errors},
    )
