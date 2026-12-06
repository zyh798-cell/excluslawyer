/**
 * 静态快照数据源：全部来自 site/demo/cases/*.json 的真实后端响应。
 * 本站不请求后端、不推理、不伪造状态。
 */
import questionnaireRaw from "@/demo/cases/questionnaire.json";
import boardRaw from "@/demo/cases/facts_board.json";
import transitionRaw from "@/demo/cases/facts_transition.json";
import opinionRaw from "@/demo/cases/opinion.json";
import routesRaw from "@/demo/cases/proceeding_routes.json";

export interface SnapshotMeta {
  captured_at: string;
  endpoint: string;
  note: string;
}

export interface QuestionField {
  field_id: string;
  label: string;
  type: string;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
}

export interface QuestionStep {
  step_id: string;
  title: string;
  description?: string;
  fields: QuestionField[];
}

export interface QuestionnaireSnapshot {
  _meta: SnapshotMeta;
  definition: {
    scenario_id: string;
    jurisdiction: string;
    steps: QuestionStep[];
    ask_prompt?: string;
  };
  submit: {
    valid: boolean;
    completed_steps: string[];
    total_steps: number;
    summary: {
      scenario_id: string;
      jurisdiction: string;
      narrative: string;
      to_verify_items?: string[];
      missing_items?: string[];
    };
  };
}

export interface TimelineEvent {
  event_id: string;
  date_label: string;
  event_text: string;
  status: string;
  fact_type: string;
}

export interface FactBoardSnapshot {
  _meta: SnapshotMeta;
  jurisdiction: string;
  parties: Array<{ party_id: string; name: string; role: string; source_text: string }>;
  timeline: TimelineEvent[];
  disputed_focus: Array<{ focus_id: string; focus: string; related_event_ids: string[] }>;
  evidence_matrix: Array<{
    evidence_id: string;
    name: string;
    evidence_type: string;
    status: string;
    direction: string;
    proves_event_ids: string[];
  }>;
  to_verify_items: string[];
  counts: Record<string, number>;
  demo_note: string;
  disclaimer: string;
}

export interface TransitionSnapshot {
  _meta: SnapshotMeta;
  board: FactBoardSnapshot;
  log: {
    ts: string;
    actor: string;
    action: string;
    target_id: string;
    target_text: string;
    basis: string;
  };
}

export interface OpinionSection {
  title: string;
  content: string;
  citation_ids: string[];
}

export interface Citation {
  statute_id: string;
  law_title: string;
  article_no: string;
  text: string;
  jurisdiction: string;
  effective_status: string;
  source_url: string;
}

export interface OpinionSnapshot {
  _meta: SnapshotMeta;
  sections: OpinionSection[];
  citations: Citation[];
  risk_level: string;
  risk_reasons: string[];
  mode: string;
  generation_mode: string;
  demo_note: string;
}

export interface RouteGuidance {
  route_id: string;
  type: string;
  name: string;
  prerequisites: string[];
  conditions: string[];
  limitation_periods: Array<{
    period_type: string;
    duration: string;
    statute_ref: string;
    citation_id: string;
    verified: boolean;
  }>;
  materials: string[];
  tradeoffs: string[];
  status: string;
  citation_ids: string[];
  note: string;
}

export interface RoutesSnapshot {
  _meta: SnapshotMeta;
  scenario_id: string;
  jurisdiction: string;
  routes: RouteGuidance[];
  recommended: string[];
  recommendation_reasons: string[];
  blocked_prerequisites: string[];
  to_verify_items: string[];
  citations: Citation[];
  demo_note: string;
  disclaimer: string;
}

export const questionnaire = questionnaireRaw as unknown as QuestionnaireSnapshot;
export const factBoard = boardRaw as unknown as FactBoardSnapshot;
export const transition = transitionRaw as unknown as TransitionSnapshot;
export const opinion = opinionRaw as unknown as OpinionSnapshot;
export const routes = routesRaw as unknown as RoutesSnapshot;

/** 已确认事实只取 transition 返回的 board，绝不在前端自行把 pending 改成 confirmed。 */
export const confirmedBoard = transition.board;
