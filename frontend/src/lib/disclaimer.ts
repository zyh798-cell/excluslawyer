/**
 * 全站统一免责口径（所有法律输出页面 + 根 layout footer 统一文案，勿改）。
 *
 * 与后端 `backend/app/models/schemas.py` 的 `OPINION_DISCLAIMER` 逐字一致；
 * 四语 README（zh-CN / en / ja / ko）免责声明段落为同一口径的叙述体展开。
 * 修改本文案时必须三处同步：本文件、后端 OPINION_DISCLAIMER、四语 README 免责段。
 */
export const LEGAL_DISCLAIMER =
  "本工具仅为法律信息研究与推演工具，输出不具备法律效力，不可用于真实诉讼，不构成法律意见，不提供需执业资质的服务，重大事项咨询对应法域持证律师。";
