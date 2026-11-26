/**
 * 分步问卷接通后端（/api/questionnaire）前端覆盖：
 * - SCENARIO_STEPS 与后端注册表 step/field 对齐（8 场景，字段不重复不遗漏）
 * - 回答回填：toBackendSteps 仅传非空值（空值交后端判未提供）
 * - 末步 422 校验失败 → 定位到出错步骤并提示（不静默跳过）
 * - 校验通过 → 服务端聚合摘要预填提问框（narrative 来自后端，非本地拼接）
 * - 服务端摘要的 fact_board 进入意见书链路（/api/opinion 携带 fact_board，优先于本地板）
 * - getQuestionnaireDefinition 拉取成功 / 未知场景 404 抛错（降级）
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor, act } from "@testing-library/react";
import Home from "@/app/page";
import {
  SCENARIOS,
  SCENARIO_STEPS,
  toBackendSteps,
  getScenario,
} from "@/config/scenarios";
import type { CaseSummary, QuestionnaireDefinition } from "@/lib/api";
import { FACT_BOARD, FACT_SET, OPINION } from "./fixtures";

/** 构造一个记录请求、按 方法+路径 路由的 fetch mock；未 mock 路径抛错（暴露意外调用）。 */
function makeMock(routes: Record<string, { status?: number; body: unknown }>) {
  const calls: { method: string; path: string; body?: unknown }[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, "");
    const method = (init?.method ?? "GET").toUpperCase();
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const entry = routes[`${method} ${path}`];
    if (!entry) throw new Error(`未 mock 的请求：${method} ${path}`);
    const status = entry.status ?? 200;
    return { ok: status < 400, status, json: async () => entry.body } as Response;
  });
  return { fn, calls };
}

/** 服务端聚合摘要（mock 用；fact_set/fact_board 复用 fixtures，confirmed 由后端降级为 claim 的口径在此保留为测试数据）。 */
const CASE_SUMMARY: CaseSummary = {
  scenario_id: "rental",
  jurisdiction: "CN",
  narrative: "【服务端聚合】租客在杭州被扣押金，争议事项为押金不退，诉求为返还押金。请分析并标注法条原文。",
  fact_set: FACT_SET,
  fact_board: FACT_BOARD,
  to_verify_items: FACT_BOARD.to_verify_items,
  missing_items: ["租房类型未填写"],
  ai_extracted: false,
  demo_note: "规则聚合，事实未经用户确认（全部为当事人陈述，未确认项保持待确认/待核实）。",
  disclaimer: "本工具仅为法律信息研究与推演工具。",
};

describe("问卷步骤分组与回答回填（config 对齐）", () => {
  it("SCENARIO_STEPS 与后端注册表 step/field 对齐：字段不重复、不遗漏（8 场景）", () => {
    for (const s of SCENARIOS) {
      const steps = SCENARIO_STEPS[s.id];
      expect(steps, `场景 ${s.id} 缺少步骤分组`).toBeTruthy();
      const grouped = steps.flatMap((st) => st.fieldKeys);
      const fieldKeys = s.fields.map((f) => f.key);
      // 每个字段恰好归入一个步骤
      expect(new Set(grouped).size).toBe(grouped.length);
      expect([...grouped].sort()).toEqual([...fieldKeys].sort());
      // step_id 唯一
      expect(new Set(steps.map((st) => st.step_id)).size).toBe(steps.length);
    }
  });

  it("toBackendSteps 仅回填非空值（空值交后端判未提供，不产生空值噪声）", () => {
    const s = getScenario("rental")!;
    const steps = toBackendSteps(s, {
      city: "杭州",
      dispute: "押金不退",
      deposit: "2000",
      // contract / rentalType / evidence 未填 → 不进 answers
    });
    const s1 = steps.find((st) => st.step_id === "S1")!;
    const s2 = steps.find((st) => st.step_id === "S2")!;
    const s3 = steps.find((st) => st.step_id === "S3")!;
    expect(s1.answers.city).toBe("杭州");
    expect(s1.answers.rentalType).toBeUndefined();
    expect(s2.answers.dispute).toBe("押金不退");
    expect(s3.answers.contract).toBeUndefined();
    expect(s3.answers.deposit).toBe("2000");
  });
});

describe("问卷末步整卷提交（接通 /api/questionnaire/submit）", () => {
  it("422 校验失败 → 定位到出错步骤并提示（不静默跳过），再作答清除提示", async () => {
    const { fn } = makeMock({
      "POST /api/questionnaire/submit": {
        status: 422,
        body: {
          detail: {
            issues: [
              {
                step_id: "S1",
                field_id: "detail",
                code: "required",
                message: "你想咨询的问题为必填项，请填写后再提交。",
              },
            ],
          },
        },
      },
    });
    vi.stubGlobal("fetch", fn);
    try {
      render(<Home />);
      fireEvent.click(screen.getByRole("button", { name: /直接提问/ }));

      // 填必填项使「生成案情摘要」可用，触发末步整卷提交
      fireEvent.change(screen.getByLabelText(/你想咨询的问题/), {
        target: { value: "房东扣我押金" },
      });
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "生成案情摘要" }));
      });

      // 422 → 定位到 S1/detail 本步提示（role=alert），且仍在第 1 步
      const alert = screen.getByTestId("questionnaire-step-issues");
      expect(alert).toBeInTheDocument();
      expect(alert.textContent).toContain("你想咨询的问题为必填项");
      expect(screen.getByText(/第 1 \/ 1 步/)).toBeInTheDocument();

      // 再次作答该字段 → 清除本步骤本字段的服务端错误提示
      fireEvent.change(screen.getByLabelText(/你想咨询的问题/), {
        target: { value: "房东无正当理由扣我 2000 元押金" },
      });
      expect(screen.queryByTestId("questionnaire-step-issues")).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("校验通过 → 服务端聚合摘要预填提问框（narrative 来自后端，非本地拼接）", async () => {
    const { fn } = makeMock({
      "POST /api/questionnaire/submit": {
        body: {
          valid: true,
          completed_steps: ["S1", "S2", "S3", "S4"],
          total_steps: 4,
          next_step_id: "",
          issues: [],
          summary: CASE_SUMMARY,
        },
      },
    });
    vi.stubGlobal("fetch", fn);
    try {
      render(<Home />);
      fireEvent.click(screen.getByRole("button", { name: /^租房与押金/ }));
      // 必填：城市 + 争议事项（rental 字段平铺：city→rentalType→dispute）
      fireEvent.change(screen.getByLabelText(/城市/), { target: { value: "杭州" } });
      fireEvent.click(screen.getByRole("button", { name: "下一步" })); // → rentalType（选填）
      fireEvent.click(screen.getByRole("button", { name: "下一步" })); // → 争议事项
      fireEvent.change(screen.getByLabelText(/争议事项/), { target: { value: "押金不退" } });
      // 选填项直接推进到末步
      for (let i = 0; i < 8; i++) {
        const next = screen.queryByRole("button", { name: "下一步" });
        if (!next) break;
        fireEvent.click(next);
      }
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "生成案情摘要" }));
      });

      // 提问框预填的是「服务端」narrative（前缀【服务端聚合】），证明走了后端而非本地 buildScenarioSummary
      await waitFor(() => {
        expect((screen.getByLabelText("法律问题描述") as HTMLTextAreaElement).value).toContain(
          "【服务端聚合】"
        );
      });
      expect((screen.getByLabelText("法律问题描述") as HTMLTextAreaElement).value).toContain(
        "押金不退"
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("服务端摘要的 fact_board 进入意见书链路（/api/opinion 携带 fact_board，未确认事实保持投影）", async () => {
    const { fn, calls } = makeMock({
      "POST /api/questionnaire/submit": {
        body: {
          valid: true,
          completed_steps: ["S1", "S2", "S3", "S4"],
          total_steps: 4,
          next_step_id: "",
          issues: [],
          summary: CASE_SUMMARY,
        },
      },
      "POST /api/opinion": { body: OPINION },
      "POST /api/facts/board": { body: FACT_BOARD },
    });
    vi.stubGlobal("fetch", fn);
    try {
      render(<Home />);
      fireEvent.click(screen.getByRole("button", { name: /^租房与押金/ }));
      fireEvent.change(screen.getByLabelText(/城市/), { target: { value: "杭州" } });
      fireEvent.click(screen.getByRole("button", { name: "下一步" })); // → rentalType（选填）
      fireEvent.click(screen.getByRole("button", { name: "下一步" })); // → 争议事项
      fireEvent.change(screen.getByLabelText(/争议事项/), { target: { value: "押金不退" } });
      for (let i = 0; i < 8; i++) {
        const next = screen.queryByRole("button", { name: "下一步" });
        if (!next) break;
        fireEvent.click(next);
      }
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "生成案情摘要" }));
      });
      await waitFor(() =>
        expect((screen.getByLabelText("法律问题描述") as HTMLTextAreaElement).value).toContain(
          "【服务端聚合】"
        )
      );

      // 生成意见书：onOpinion 应把服务端聚合板（summaryBoard）作为 fact_board 传入
      await act(async () => {
        fireEvent.click(screen.getByRole("button", { name: /生成法律意见书/ }));
      });
      await waitFor(() => {
        const opinionCall = calls.find((c) => c.path === "/api/opinion");
        const body = opinionCall?.body as { fact_board?: unknown } | undefined;
        expect(body?.fact_board).toEqual(FACT_BOARD);
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("问卷定义拉取（getQuestionnaireDefinition）", () => {
  it("拉取成功返回步骤/选项/校验结构（场景×法域）", async () => {
    const defn: QuestionnaireDefinition = {
      scenario_id: "rental",
      jurisdiction: "CN",
      base_of: "CN",
      steps: [
        {
          step_id: "S1",
          title: "租赁基本事实",
          description: "",
          fields: [
            {
              field_id: "city",
              label: "城市",
              type: "short_text",
              required: true,
              options: [],
              placeholder: "例如：杭州",
              hint: "",
              max_length: 50,
            },
          ],
        },
      ],
      ask_prompt: "请分析押金归属依据。",
    };
    const { fn } = makeMock({
      "POST /api/questionnaire/definition?scenario_id=rental&jurisdiction=CN": {
        body: defn,
      },
    });
    vi.stubGlobal("fetch", fn);
    try {
      const { getQuestionnaireDefinition } = await import("@/lib/api");
      const got = await getQuestionnaireDefinition("rental", "CN");
      expect(got.scenario_id).toBe("rental");
      expect(got.steps[0].fields[0].field_id).toBe("city");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("未知场景/未开放法域 → 404 抛错（由调用方降级本地配置）", async () => {
    const { fn } = makeMock({
      "POST /api/questionnaire/definition?scenario_id=nope&jurisdiction=CN": {
        status: 404,
        body: { detail: "未知场景或法域未开放" },
      },
    });
    vi.stubGlobal("fetch", fn);
    try {
      const { getQuestionnaireDefinition } = await import("@/lib/api");
      await expect(getQuestionnaireDefinition("nope" as never, "CN")).rejects.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
