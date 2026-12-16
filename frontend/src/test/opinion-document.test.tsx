/**
 * 五段式法律意见书（结构化 document）前端覆盖：
 * - 五段齐全渲染（顺序固定，缺一不可）
 * - 引用条目展示与点击溯源（法条原文 / 法域 / 时效 / 官源链接）
 * - 事实双字段隔离（已确认 vs 假设/待核实）
 * - 证据不足标注 + 风险三档配色 + 四条争议解决路径
 * - 限制提示段常驻（不在通俗模式折叠区内）
 * - OpinionPanel 三态容器（加载中 / 空态 / 报错）
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import OpinionView from "@/components/OpinionView";
import OpinionPanel from "@/components/OpinionPanel";
import { setPlainMode } from "@/lib/plain-mode";
import { OPINION_DOC } from "./fixtures";

describe("OpinionView 五段式结构化意见书", () => {
  beforeEach(() => setPlainMode("pro"));

  it("五段齐全、顺序固定（一~五，缺一不可）", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    const titles = ["一、事实认定", "二、法律适用", "三、风险等级", "四、行动建议", "五、限制提示"];
    const nodes = titles.map((t) => screen.getByText(t));
    nodes.forEach((n) => expect(n.tagName).toBe("H3"));
    for (let i = 1; i < nodes.length; i++) {
      expect(
        nodes[i - 1].compareDocumentPosition(nodes[i]) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    }
  });

  it("事实认定：已确认事实与假设/待核实分离，待核实事项归集", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    expect(screen.getByText("已确认事实")).toBeInTheDocument();
    expect(screen.getByText(/假设或待核实事实（显式标注/)).toBeInTheDocument();
    expect(screen.getAllByText(/公司拖欠三个月工资/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/【待核实】据说还有加班费争议/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/【假设】如果协商不成/).length).toBeGreaterThan(0);
    expect(screen.getByText("待核实事项")).toBeInTheDocument();
    expect(screen.getByText("当事人")).toBeInTheDocument();
    expect(screen.getByText("争议焦点")).toBeInTheDocument();
    expect(screen.getByText("证据材料")).toBeInTheDocument();
  });

  it("法律适用：法域归类 + 结论逐条对应引用 + 证据不足标注", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    expect(screen.getByText("法域适用")).toBeInTheDocument();
    expect(screen.getAllByText("中国").length).toBeGreaterThan(0);
    // 正常结论挂可溯源引用 chip
    expect(
      screen.getByRole("button", { name: /引用溯源 中华人民共和国民法典 第五百七十七条/ })
    ).toBeInTheDocument();
    // 证据不足行：显式标注、不挂引用
    expect(screen.getByText("证据不足")).toBeInTheDocument();
    expect(screen.getByText("证据不足/未检索到适用依据")).toBeInTheDocument();
    expect(screen.getByText(/加班费部分未命中直接对应法条/)).toBeInTheDocument();
  });

  it("引用条目点击溯源：法条原文 / 法域 / 时效 / 官源链接", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    const chip = screen.getByRole("button", {
      name: /引用溯源 中华人民共和国民法典 第五百七十七条/,
    });
    expect(chip).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(chip);
    expect(chip).toHaveAttribute("aria-expanded", "true");
    // 法条原文
    expect(screen.getByText(/当事人一方不履行合同义务/)).toBeInTheDocument();
    // 官源链接（仅限官源白名单域名）
    expect(screen.getByRole("link", { name: /官方法规源/ })).toHaveAttribute(
      "href",
      "https://flk.npc.gov.cn/"
    );
    // 法域徽章 + 时效
    expect(screen.getAllByText("中国").length).toBeGreaterThan(1);
    expect(screen.getByText("时效：effective")).toBeInTheDocument();
  });

  it("风险等级：三档配色 + 定级依据（不预测胜诉）", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    const headerChip = screen.getByText("风险：中");
    expect(headerChip.className).toContain("text-dt-ink");
    const sectionChip = screen.getByText("风险等级：中");
    expect(sectionChip.className).toContain("text-dt-ink");
    expect(screen.getByText(/只基于已确认事实与检索依据判断/)).toBeInTheDocument();
    expect(screen.getByText(/定级依据：已确认事实 1 条/)).toBeInTheDocument();
    expect(screen.getByText(/不构成必胜结论/)).toBeInTheDocument();
  });

  it("风险三档配色标识（高=danger 低=ok 中=warn）", () => {
    const { rerender } = render(<OpinionView opinion={{ ...OPINION_DOC, risk_level: "high" }} />);
    expect(screen.getByText("风险：高").className).toContain("text-dt-ink");
    rerender(<OpinionView opinion={{ ...OPINION_DOC, risk_level: "low" }} />);
    expect(screen.getByText("风险：低").className).toContain("text-dt-ink");
    rerender(<OpinionView opinion={{ ...OPINION_DOC, risk_level: "medium" }} />);
    expect(screen.getByText("风险：中").className).toContain("text-dt-ink");
  });

  it("行动建议：协商/调解/仲裁/诉讼四路径 + 时效提示 + 资质边界", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    for (const p of ["协商", "调解", "仲裁", "诉讼"]) {
      expect(screen.getByText(p)).toBeInTheDocument();
    }
    expect(screen.getByText(/劳动争议仲裁时效通常为 1 年/)).toBeInTheDocument();
    expect(screen.getByText(/普通民事诉讼时效通常为 3 年/)).toBeInTheDocument();
    expect(screen.getByText(/不提供刑事辩护策略、诉讼代理等需执业资质的服务/)).toBeInTheDocument();
    expect(screen.getByText("步骤")).toBeInTheDocument();
    expect(screen.getByText("争议解决路径与时效")).toBeInTheDocument();
  });

  it("五、限制提示常驻：固定免责口径 + 假设/未核实/信息边界，不在折叠区", () => {
    setPlainMode("plain"); // 通俗模式下仍常驻
    const { container } = render(<OpinionView opinion={OPINION_DOC} />);
    const lim = container.querySelector('section[data-always-open="true"]');
    expect(lim).not.toBeNull();
    expect(lim!.textContent).toContain("五、限制提示");
    expect(lim!.textContent).toContain("本工具仅为法律信息研究与推演工具，输出不具备法律效力");
    expect(lim!.textContent).toContain("不可用于真实诉讼，不构成法律意见");
    expect(lim!.textContent).toContain("本次用到的假设");
    expect(lim!.textContent).toContain("【假设】如果协商不成");
    expect(lim!.textContent).toContain("未核实事项");
    expect(lim!.textContent).toContain("【待核实】据说还有加班费争议");
    expect(lim!.textContent).toContain("信息边界");
    expect(lim!.textContent).toContain("不接入 Westlaw");
    // 常驻不可关闭：不在 details 折叠区内
    expect(lim!.closest("details")).toBeNull();
    // 通俗模式下一~四段进折叠区，五段独在外
    expect(screen.getByText("一、事实认定").closest("details")).not.toBeNull();
    // 全局免责声明（LegalDisclaimer）与第五段限制提示同为统一口径，各渲染一处
    expect(screen.getAllByText(/本工具仅为法律信息研究与推演工具/).length).toBeGreaterThanOrEqual(2);
  });

  it("头部口径徽章：AI 生成 / 模板模式 / 演示生成 / NLI 状态", () => {
    render(<OpinionView opinion={OPINION_DOC} />);
    expect(screen.getByText("AI 生成")).toBeInTheDocument();
    expect(screen.getByText("模板模式 · 未调用大模型")).toBeInTheDocument();
    expect(screen.getByText("演示生成")).toBeInTheDocument();
    expect(screen.getByText(/NLI：一致/)).toBeInTheDocument();
    expect(screen.getByText(/演示生成：未配置服务端 LLM/)).toBeInTheDocument();
  });
});

describe("OpinionPanel 三态容器（加载中/空态/报错/成功）", () => {
  beforeEach(() => setPlainMode("pro"));

  it("加载中：骨架屏 aria-busy", () => {
    render(<OpinionPanel opinion={null} loading />);
    const el = screen.getByTestId("opinion-loading");
    expect(el).toHaveAttribute("aria-busy", "true");
    expect(el).toHaveAttribute("aria-live", "polite");
  });

  it("空态：入口按钮无输入禁用，点击触发生成", () => {
    const onGenerate = vi.fn();
    const { rerender } = render(
      <OpinionPanel opinion={null} hasInput={false} onGenerate={onGenerate} />
    );
    expect(screen.getByTestId("opinion-empty")).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /空态入口/ });
    expect(btn).toBeDisabled();
    rerender(<OpinionPanel opinion={null} hasInput onGenerate={onGenerate} />);
    fireEvent.click(screen.getByRole("button", { name: /空态入口/ }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("报错：role=alert + 重试按钮", () => {
    const onGenerate = vi.fn();
    render(
      <OpinionPanel opinion={null} error="检索服务暂不可用" hasInput onGenerate={onGenerate} />
    );
    expect(screen.getByTestId("opinion-error")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("检索服务暂不可用");
    fireEvent.click(screen.getByRole("button", { name: /重试生成/ }));
    expect(onGenerate).toHaveBeenCalledTimes(1);
  });

  it("成功态：五段结构化渲染 + FactPanel", () => {
    render(<OpinionPanel opinion={OPINION_DOC} hasInput />);
    expect(screen.getByTestId("opinion-result")).toBeInTheDocument();
    expect(screen.getByText("一、事实认定")).toBeInTheDocument();
    expect(screen.getByText("五、限制提示")).toBeInTheDocument();
    // FactPanel 一并挂载（四类事实）
    expect(screen.getByText(/四类事实（4 条）/)).toBeInTheDocument();
  });
});
