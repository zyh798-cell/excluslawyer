/**
 * 案件事实板（四分区 + 状态流转）前端覆盖：
 * - 四分区渲染（当事人关系/时间线/争议焦点/证据矩阵）
 * - 待确认/已确认视觉区分（语义令牌）+ 时间不明/待核实标注
 * - 确认（带依据输入）/ 撤回交互
 * - 加载中 / 空态 / 报错重试三态
 * - 限制提示常驻（全站固定免责口径）+ AI 生成标注 + 操作记录
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import FactBoardPanel from "@/components/FactBoardPanel";
import { setPlainMode } from "@/lib/plain-mode";
import { FACT_BOARD, FACT_BOARD_CONFIRMED } from "./fixtures";

describe("FactBoardPanel 四分区渲染", () => {
  beforeEach(() => setPlainMode("pro"));

  it("四分区齐全：当事人关系/时间线/争议焦点/证据矩阵", () => {
    render(<FactBoardPanel board={FACT_BOARD} />);
    for (const title of ["一、当事人与关系", "二、时间线", "三、争议焦点", "四、证据矩阵"]) {
      expect(screen.getByText(title)).toBeInTheDocument();
    }
    // 当事人卡：称谓 + 角色 + 关系（P1 名称与角色 chip 同文，用 getAllByText）
    expect(screen.getAllByText("劳动者").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("公司")).toBeInTheDocument();
    expect(screen.getAllByText(/劳动关系/).length).toBeGreaterThan(0);
    expect(screen.getByText(/出处：/)).toBeInTheDocument();
    // 证据矩阵：名称 + 类型
    expect(screen.getByText("工资条")).toBeInTheDocument();
    expect(screen.getByText("考勤记录")).toBeInTheDocument();
    expect(screen.getAllByText(/电子数据/).length).toBeGreaterThan(0);
    // 焦点原文
    expect(screen.getAllByText(/要求公司支付拖欠工资并索赔/).length).toBeGreaterThan(0);
  });

  it("状态视觉区分：已确认=ok 令牌、待确认/待核实=warn 令牌，时间不明显式标注", () => {
    render(<FactBoardPanel board={FACT_BOARD} />);
    const confirmedChip = screen.getByText("已确认").closest(".chip") as HTMLElement;
    expect(confirmedChip.className).toContain("text-dt-ink");
    const pendingChip = screen.getByText("待确认").closest(".chip") as HTMLElement;
    expect(pendingChip.className).toContain("text-dt-ink");
    // 待核实显式标注（来源 + 状态）
    expect(screen.getAllByText("待核实").length).toBeGreaterThanOrEqual(1);
    // 时间不明（T2/T3 time_known=false）
    expect(screen.getAllByText("时间不明").length).toBe(2);
    // 原语义徽章：主张（claim）
    expect(screen.getByText("主张")).toBeInTheDocument();
  });

  it("头部统计与 AI 生成 / 演示抽取标注", () => {
    render(<FactBoardPanel board={FACT_BOARD} />);
    expect(screen.getByText(/已确认 × 1/)).toBeInTheDocument();
    expect(screen.getByText(/待确认 × 1/)).toBeInTheDocument();
    expect(screen.getByText(/待核实 × 1/)).toBeInTheDocument();
    expect(screen.getByText("AI 生成")).toBeInTheDocument();
    expect(screen.getByText("演示抽取")).toBeInTheDocument();
    expect(screen.getByText(/演示抽取：规则分句/)).toBeInTheDocument();
  });

  it("限制提示常驻（全站固定免责口径，不在折叠区）", () => {
    setPlainMode("plain");
    const { container } = render(<FactBoardPanel board={FACT_BOARD} />);
    expect(screen.getByText(/本工具仅为法律信息研究与推演工具/)).toBeInTheDocument();
    expect(screen.getByText(/重大事项咨询对应法域持证律师/)).toBeInTheDocument();
    // 免责不在 details 折叠区内（常驻）
    const disclaimer = screen.getByText(/本工具仅为法律信息研究与推演工具/).closest("p");
    expect(disclaimer!.closest("details")).toBeNull();
    expect(container.querySelector("details")).toBeNull();
  });
});

describe("FactBoardPanel 确认 / 撤回交互", () => {
  beforeEach(() => setPlainMode("pro"));

  it("确认：点击展开依据输入（默认预填），提交回调带依据", () => {
    const onTransition = vi.fn().mockResolvedValue(undefined);
    render(<FactBoardPanel board={FACT_BOARD} onTransition={onTransition} />);
    fireEvent.click(screen.getByRole("button", { name: "确认事实 T2" }));
    const input = screen.getByLabelText("确认依据 T2") as HTMLInputElement;
    expect(input.value).toBe("基于当事人陈述");
    fireEvent.change(input, { target: { value: "当事人陈述：公司拖欠三个月工资" } });
    fireEvent.click(screen.getByRole("button", { name: "确认提交 T2" }));
    expect(onTransition).toHaveBeenCalledTimes(1);
    expect(onTransition).toHaveBeenCalledWith("T2", "confirm", "当事人陈述：公司拖欠三个月工资");
  });

  it("确认：依据为空时提交禁用（后端校验的前端镜像）", () => {
    render(<FactBoardPanel board={FACT_BOARD} onTransition={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "确认事实 T2" }));
    const input = screen.getByLabelText("确认依据 T2");
    fireEvent.change(input, { target: { value: "   " } });
    expect(screen.getByRole("button", { name: "确认提交 T2" })).toBeDisabled();
  });

  it("撤回：confirmed 事件出现撤回按钮，回调 action=retract", () => {
    const onTransition = vi.fn().mockResolvedValue(undefined);
    render(<FactBoardPanel board={FACT_BOARD_CONFIRMED} onTransition={onTransition} />);
    fireEvent.click(screen.getByRole("button", { name: "撤回确认 T2" }));
    expect(onTransition).toHaveBeenCalledTimes(1);
    expect(onTransition).toHaveBeenCalledWith("T2", "retract", "");
  });

  it("操作记录（留痕）渲染：谁确认、何时、基于哪条陈述", () => {
    render(<FactBoardPanel board={FACT_BOARD_CONFIRMED} />);
    expect(screen.getByText("操作记录（状态流转留痕）")).toBeInTheDocument();
    expect(screen.getByText(/用户 确认/)).toBeInTheDocument();
    expect(screen.getByText(/当事人陈述：公司拖欠三个月工资（另见工资条 E1）/)).toBeInTheDocument();
    expect(screen.getByText("2026-11-21T15:12:00+00:00")).toBeInTheDocument();
  });
});

describe("FactBoardPanel 焦点/证据溯源展开", () => {
  beforeEach(() => setPlainMode("pro"));

  it("争议焦点溯源：点击展开关联事实节点（带状态）", () => {
    render(<FactBoardPanel board={FACT_BOARD} />);
    const btn = screen.getByRole("button", { name: "焦点溯源 F1" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    // 展开后：焦点原文 + 关联事件 T2 文本各出现一处（共 ≥2）
    expect(
      screen.getAllByText(/公司拖欠张某三个月工资，我要求公司支付拖欠工资并索赔/).length
    ).toBeGreaterThanOrEqual(2);
  });

  it("证据详情：CitationChip 式展开，显示证明的事实与类型", () => {
    render(<FactBoardPanel board={FACT_BOARD} />);
    const btn = screen.getByRole("button", { name: "证据详情 E1" });
    expect(btn).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText(/证明事实：/)).toBeInTheDocument();
  });
});

describe("FactBoardPanel 三态容器", () => {
  beforeEach(() => setPlainMode("pro"));

  it("加载中：骨架屏 aria-busy", () => {
    render(<FactBoardPanel board={null} loading />);
    const el = screen.getByTestId("factboard-loading");
    expect(el).toHaveAttribute("aria-busy", "true");
    expect(el).toHaveAttribute("aria-live", "polite");
  });

  it("空态：无输入禁用生成按钮；有输入点击触发 onGenerate", () => {
    const onGenerate = vi.fn();
    const { rerender } = render(<FactBoardPanel board={null} hasInput={false} onGenerate={onGenerate} />);
    expect(screen.getByTestId("factboard-empty")).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: "生成意见书并构建事实板" });
    expect(btn).toBeDisabled();
    rerender(<FactBoardPanel board={null} hasInput onGenerate={onGenerate} />);
    fireEvent.click(screen.getByRole("button", { name: "生成意见书并构建事实板" }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("报错：role=alert + 重试按钮", () => {
    const onRetry = vi.fn();
    render(<FactBoardPanel board={null} error="事实板构建失败" onRetry={onRetry} />);
    expect(screen.getByTestId("factboard-error")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("事实板构建失败");
    fireEvent.click(screen.getByRole("button", { name: "重试生成" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
