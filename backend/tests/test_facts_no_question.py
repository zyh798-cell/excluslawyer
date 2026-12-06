# -*- coding: utf-8 -*-
"""P1 回归：用户诉求提示句（ask_prompt）不得被当成待核实事实。

源头：questionnaire_service.build_narrative 只拼客观案情；
ask_prompt 由 CaseSummary.ask_prompt 独立字段回传。
不修改 structure_facts 分句逻辑，不加关键词启发式过滤。
"""

import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.models.schemas import QuestionnaireSubmitRequest, StepAnswer
from app.services.facts_service import structure_facts
from app.services.questionnaire_defs import get_definition
from app.services.questionnaire_service import build_narrative, validate_submit

ASK = (
    "请分析我的请求权基础（是否需劳动仲裁前置）、金额与计算方式、时效风险，"
    "以及下一步应准备的证据清单，并标注对应法条原文"
)

ANSWERS = [
    StepAnswer(step_id="S1", answers={"hireDate": "2023-03-01", "contractType": "已签书面劳动合同"}),
    StepAnswer(step_id="S2", answers={"dispute": "拖欠工资", "leaveReason": "仍在职（未离职）"}),
    StepAnswer(
        step_id="S3",
        answers={
            "claim": "张某要求星海科技有限公司补发2024年5月至7月拖欠工资21600元。",
            "settlement": "部分未结",
        },
    ),
]


def _narrative_and_defn():
    defn = get_definition("employment", "CN")
    return defn, build_narrative(defn, ANSWERS)


def test_ask_prompt_excluded_from_narrative():
    defn, narrative = _narrative_and_defn()
    assert ASK in defn.ask_prompt
    assert ASK not in narrative
    assert "欠薪或补偿诉求" in narrative
    assert narrative.endswith("。")


def test_no_long_question_fact_after_source_fix():
    _, narrative = _narrative_and_defn()
    facts = structure_facts(narrative).facts
    bad_prefixes = ("请", "如何", "是否", "能否")
    offenders = [f.text for f in facts if f.text.startswith(bad_prefixes) and len(f.text) > 30]
    assert offenders == [], offenders


def test_fact_count_drops_only_the_question_sentence():
    _, narrative = _narrative_and_defn()
    # 复现旧拼接口径：客观叙述 + 诉求提示句
    legacy_narrative = f"{narrative}{ASK}。"
    old_facts = [f.text for f in structure_facts(legacy_narrative).facts]
    new_facts = [f.text for f in structure_facts(narrative).facts]
    assert len(old_facts) == len(new_facts) + 1
    assert new_facts == old_facts[:-1]
    assert old_facts[-1] == ASK


def test_prompt_exposed_as_independent_summary_field():
    req = QuestionnaireSubmitRequest(
        scenario_id="employment",
        jurisdiction="CN",
        steps=ANSWERS,
        submit_all=True,
    )
    resp, issues = validate_submit(req)
    assert issues is None
    summary = resp.summary
    assert summary is not None
    assert ASK in summary.ask_prompt
    assert ASK not in summary.narrative
    assert len(summary.fact_set.facts) == len(structure_facts(summary.narrative).facts)
    assert all(f.text != ASK for f in summary.fact_set.facts)
