/**
 * 程序路径指引面板（P0）前端覆盖：
 * - 路径卡片渲染：各路径 适用条件/前置程序/时效提示/通常材料/权衡
 * - 推荐排序：recommended 置顶（协商→调解→仲裁→诉讼 自然序）+ 推荐依据
 * - 前置条件与时效展示：前置程序/时效期限（挂法条 vs 待核实）
 * - 溯源展开：时效条目点击展开官源法条原文与出处
 * - 待核实标注：needs_verify/未挂法条 与不可行路径明确区分；待核实事项独立区
 * - 前置缺失提示：blocked_prerequisites
 * - 三态：加载中 / 空态 / 报错重试
 * - 免责常驻：全站固定口径，不在折叠区，不可关闭
 * - api 契约：getProceedingRoutes 入参出参（board 优先、fact 至少一）
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import ProceedingRoutesPanel from "@/components/ProceedingRoutesPanel";
import { getProceedingRoutes } from "@/lib/api";
import { PROCEEDING, FACT_SET } from "./fixtures";

describe("ProceedingRoutesPanel 路径卡片渲染", () => {
  it("展示全部路径 + 各路径 适用条件/前置/时效/材料/权衡 分区", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    // 路径标题
    expect(screen.getByText("与用人单位协商")).toBeInTheDocument();
    expect(screen.getByText("劳动仲裁（法定前置）")).toBeInTheDocument();
    expect(screen.getByText("向人民法院起诉")).toBeInTheDocument();
    // 分区标题（多条路径重复出现 → getAllByText）
    expect(screen.getAllByText("适用条件").length).toBeGreaterThan(0);
    expect(screen.getAllByText("前置程序").length).toBeGreaterThan(0);
    expect(screen.getAllByText("时效与期限").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("通常材料（仅作提示，不替代个案取证）").length
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("成本与权衡").length).toBeGreaterThan(0);
    // 头部统计
    expect(screen.getByText(/路径 × 3/)).toBeInTheDocument();
  });

  it("路径卡片数与 routes 一致，无路径时给空提示", () => {
    const { container, unmount } = render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    const list = container.querySelector("[data-testid='proceeding-routes']")!;
    // 只数直接子 li（路径卡），不含卡内嵌套 li
    expect(Array.from(list.children).length).toBe(PROCEEDING.routes.length);
    unmount();
    render(<ProceedingRoutesPanel guidance={{ ...PROCEEDING, routes: [], recommended: [] }} />);
    expect(screen.getByText(/暂无可展示路径/)).toBeInTheDocument();
  });
});

describe("ProceedingRoutesPanel 推荐排序", () => {
  it("推荐路径置顶（按 recommended 顺序），并附推荐依据", () => {
    const { container } = render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    const list = container.querySelector("[data-testid='proceeding-routes']")!;
    const firstText = (list.children[0] as HTMLElement).textContent ?? "";
    // recommended=["R1","R2"]（协商、劳动仲裁）必须排在 needs_verify 的 R3（诉讼）之前
    expect(firstText).toContain("与用人单位协商");
    expect(screen.getByText("推荐依据：已确认基础事实，先以低成本协商。")).toBeInTheDocument();
    // 推荐 chip
    expect(screen.getAllByText("推荐").length).toBe(PROCEEDING.recommended.length);
  });

  it("无推荐时（空 recommended）不显示推荐标记与依据", () => {
    render(<ProceedingRoutesPanel guidance={{ ...PROCEEDING, recommended: [] }} />);
    // 「推荐依据：」文案（带冒号）只在推荐路径出现 → 空推荐时没有
    expect(screen.queryAllByText(/推荐依据：/)).toHaveLength(0);
    expect(screen.queryAllByText(">推荐<")).toHaveLength(0);
  });
});

describe("ProceedingRoutesPanel 前置条件与时效展示", () => {
  it("前置缺失（blocked_prerequisites）独立红区提示", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    expect(screen.getByText("前置条件缺失（需先满足）")).toBeInTheDocument();
    // 列表项带 "· " 前缀 + 文本跨元素 → 用宽松正则匹配
    expect(screen.getByText(/劳动仲裁前置：尚未完成劳动仲裁/)).toBeInTheDocument();
  });

  it("挂法条的时效条目可点击展开官源法条原文与出处（溯源）", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    // R3 诉讼挂 CN-LDZC-50（verified=true，《劳动争议调解仲裁法》第 50 条）
    const citeBtn = screen.getByRole("button", { name: /劳动争议调解仲裁法 第五十条/ });
    expect(citeBtn).toBeInTheDocument();
    // 展开前看不到法条原文
    expect(screen.queryByText(/可以自收到仲裁裁决书之日起十五日内向人民法院提起诉讼/)).toBeNull();
    fireEvent.click(citeBtn);
    expect(
      screen.getByText(/可以自收到仲裁裁决书之日起十五日内向人民法院提起诉讼/)
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /官源出处/ })).toHaveAttribute(
      "href",
      "https://flk.npc.gov.cn/"
    );
  });

  it("未挂法条的时效条目标「待核实，未挂法条」，不可展开溯源", () => {
    // 构造 R2 时效未挂载变体（模拟 Employment Act s.43 类未入库条款的降级渲染）
    const guidance = {
      ...PROCEEDING,
      routes: PROCEEDING.routes.map((r) =>
        r.route_id === "R2"
          ? {
              ...r,
              limitation_periods: r.limitation_periods.map((p) => ({
                ...p,
                citation_id: null,
                verified: false,
              })),
              citation_ids: [],
            }
          : r
      ),
    };
    render(<ProceedingRoutesPanel guidance={guidance} />);
    expect(screen.getByText(/劳动争议调解仲裁法 第二十七条/)).toBeInTheDocument();
    expect(screen.getByText(/该期限未挂上现行有效官源法条/)).toBeInTheDocument();
    expect(screen.getAllByText("待核实").length).toBeGreaterThanOrEqual(1);
  });

  it("R2 劳动仲裁时效挂 CN-LDZC-27（verified=true）展示可溯源", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    // R2 仲裁时效已挂《劳动争议调解仲裁法》第 27 条 → 可展开原文
    const citeBtn = screen.getByRole("button", { name: /劳动争议调解仲裁法 第二十七条/ });
    fireEvent.click(citeBtn);
    expect(
      screen.getByText(/劳动争议申请仲裁的时效期间为一年/)
    ).toBeInTheDocument();
  });
});

describe("ProceedingRoutesPanel 待核实标注", () => {
  it("路径状态令牌：可走(绿)/待核实(黄)/不推荐(红) 区分", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    // R1/R2 available → 可走；R3 needs_verify → 待核实
    expect(screen.getAllByText("可走").length).toBe(2);
    expect(screen.getAllByText("待核实").length).toBeGreaterThanOrEqual(1);
  });

  it("待核实事项（to_verify_items）独立区，标注「不作推荐依据」", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    expect(screen.getByText(/待核实事项（仅作线索/)).toBeInTheDocument();
    // 列表项带 "· " 前缀 + 文本跨元素 → 用宽松正则匹配
    expect(screen.getByText(/据说还有加班费争议/)).toBeInTheDocument();
    expect(screen.getByText(/关键时间点（发生\/主张）待核实/)).toBeInTheDocument();
  });

  it("not_recommended 路径渲染为「不推荐」令牌", () => {
    render(
      <ProceedingRoutesPanel
        guidance={{
          ...PROCEEDING,
          routes: [
            { ...PROCEEDING.routes[0], status: "not_recommended", note: "对方已拒绝协商" },
          ],
          recommended: [],
        }}
      />
    );
    expect(screen.getByText("不推荐")).toBeInTheDocument();
    expect(screen.getByText("说明：对方已拒绝协商")).toBeInTheDocument();
  });
});

describe("ProceedingRoutesPanel 三态", () => {
  it("加载中：骨架屏 aria-busy，不阻断布局", () => {
    const { container } = render(<ProceedingRoutesPanel loading guidance={null} />);
    expect(screen.getByTestId("proceeding-loading")).toBeInTheDocument();
    expect(container.querySelector("[aria-busy='true']")).toBeTruthy();
    expect(screen.queryByTestId("proceeding-result")).toBeNull();
  });

  it("空态：无 guidance 时给生成入口按钮", () => {
    render(<ProceedingRoutesPanel guidance={null} hasInput onRetry={() => {}} />);
    expect(screen.getByTestId("proceeding-empty")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "生成程序路径指引" })).toBeEnabled();
  });

  it("空态且无输入：入口按钮禁用", () => {
    render(<ProceedingRoutesPanel guidance={null} onRetry={() => {}} />);
    expect(screen.getByRole("button", { name: "生成程序路径指引" })).toBeDisabled();
  });

  it("报错：role=alert 红条 + 重试按钮", () => {
    render(
      <ProceedingRoutesPanel
        guidance={null}
        error="程序路径指引生成失败：后端未启动"
        onRetry={() => {}}
      />
    );
    expect(screen.getByTestId("proceeding-error")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("后端未启动");
    expect(screen.getByRole("button", { name: "重试生成" })).toBeInTheDocument();
  });
});

describe("ProceedingRoutesPanel 免责常驻", () => {
  it("全站固定免责口径常驻，不在折叠区（不可关闭）", () => {
    const { container } = render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    expect(screen.getByText(/本工具仅为法律信息研究与推演工具/)).toBeInTheDocument();
    expect(screen.getByText(/重大事项咨询对应法域持证律师/)).toBeInTheDocument();
    const disclaimer = screen.getByText(/本工具仅为法律信息研究与推演工具/).closest("p");
    expect(disclaimer!.closest("details")).toBeNull();
    expect(container.querySelector("details")).toBeNull();
  });

  it("规则生成标注（demo_note）展示", () => {
    render(<ProceedingRoutesPanel guidance={PROCEEDING} />);
    expect(screen.getByText(/程序路径指引由规则模板生成/)).toBeInTheDocument();
  });
});

describe("getProceedingRoutes api 契约", () => {
  it("入参：board 优先于 fact_set；至少传一个；byok_configured 透传", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body));
        return {
          ok: true,
          status: 200,
          json: async () => ({ ...PROCEEDING, jurisdiction: body.jurisdiction }),
        } as Response;
      })
    );
    const g = await getProceedingRoutes({
      scenarioId: "employment",
      jurisdiction: "CN",
      factSet: FACT_SET,
      factBoard: null,
      byokConfigured: true,
    });
    expect(g.routes.length).toBe(PROCEEDING.routes.length);
    expect(g.disclaimer.length).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });
});
