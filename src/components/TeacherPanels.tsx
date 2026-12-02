import { Crown, Flame, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { Awards, ClassInfo, Node, Participant } from "../lib/classroom";
import { colorOf } from "../map/palette";
import { BranchEditor, type BranchDraft } from "../pages/Teacher";
import { KingList, NameModeSwitch, ReactionCounts, Stepper } from "./bits";

type Act = (path: string, method: string, body?: unknown) => Promise<unknown>;

/** showNames 가 꺼져 있으면(익명 반) 순위는 개수만, 학생 목록에는 개수를 빼고 이름만 보인다. */
export function StatsPanel({ awards, nodes, people, activeBranch, showNames = true }: {
  awards: Awards; nodes: Node[]; people: Participant[]; activeBranch: number | null; showNames?: boolean;
}) {
  const popular = nodes.filter(n => n.votes >= 5 && n.authorId != null).sort((a, b) => b.votes - a.votes);
  const active = nodes.find(n => n.id === activeBranch);
  const name = (id: number | null) => (showNames ? people.find(p => p.id === id)?.name ?? "" : "");
  return (
    <div className="flex flex-col gap-6">
      {active && (
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: `${colorOf(active.color)}1a` }}>
          <Flame size={20} style={{ color: colorOf(active.color) }} aria-hidden />
          <p className="text-[15px] font-bold">지금 「{active.text}」 가지가 가장 빠르게 자라고 있어요</p>
        </div>
      )}
      <KingList title="아이디어 왕" icon="idea" people={awards.ideaKings} metric={p => p.ideas} unit="개" empty="첫 아이디어를 기다리고 있어요." anonymous={!showNames} />
      <KingList title="공감 왕" icon="heart" people={awards.heartKings} metric={p => p.hearts} unit="개" empty="아직 지지를 받은 친구가 없어요." anonymous={!showNames} />
      <section>
        <h3 className="flex items-center gap-2 text-[15px] font-extrabold">
          <span className="grid h-7 w-7 place-items-center rounded-full bg-[#FFF4CC] text-[#D99A00]"><Crown size={15} strokeWidth={2.6} aria-hidden /></span>
          인기 아이디어
        </h3>
        {popular.length === 0 ? (
          <p className="mt-2 text-sm text-ink-3">지지를 5개 받으면 왕관이 붙어요.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1.5">
            {popular.map(n => (
              <li key={n.id} className="flex items-center gap-2 rounded-2xl bg-paper px-3 py-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorOf(n.color) }} />
                <span className="min-w-0 flex-1 truncate font-semibold">{n.text}</span>
                <span className="text-xs text-ink-3">{name(n.authorId)}</span>
                <ReactionCounts reactions={n.reactions} className="text-sm" />
              </li>
            ))}
          </ul>
        )}
      </section>
      <section>
        <h3 className="text-[15px] font-extrabold">들어온 학생 {people.length}명</h3>
        {people.length === 0 ? (
          <p className="mt-2 text-sm text-ink-3">QR 코드나 반 코드로 들어오면 여기에 보여요.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {[...people].sort((a, b) => a.studentNo.localeCompare(b.studentNo)).map(p => (
              <li key={p.id} className="rounded-full bg-paper px-3 py-1 text-sm">
                <span className="font-semibold">{p.name}</span>
                {showNames && <span className="ml-1 text-ink-3" aria-label={`아이디어 ${p.ideas}개, 받은 지지 ${p.hearts}개`}>💡{p.ideas} · 지지 {p.hearts}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function BranchRow({ node, act, count }: { node: Node; act: Act; count: number }) {
  const [draft, setDraft] = useState<BranchDraft>({ text: node.text, color: node.color, icon: node.icon });
  useEffect(() => { setDraft({ text: node.text, color: node.color, icon: node.icon }); }, [node.text, node.color, node.icon]);
  const dirty = draft.text !== node.text || draft.color !== node.color || draft.icon !== node.icon;
  return (
    <li>
      <BranchEditor value={draft} onChange={setDraft} />
      <div className="mt-1 flex items-center justify-end gap-1 px-1">
        <span className="mr-auto text-xs text-ink-3">아이디어 {count}개</span>
        <button onClick={() => {
          if (confirm(`「${node.text}」 가지를 지울까요?${count ? ` 아래 아이디어 ${count}개도 함께 지워져요.` : ""}`)) act(`/api/classes/{id}/nodes/${node.id}`, "DELETE").catch(e => alert(e.message));
        }} className="flex h-9 items-center gap-1 rounded-full px-3 text-sm font-semibold text-ink-3 hover:bg-paper hover:text-danger">
          <Trash2 size={15} aria-hidden /> 지우기
        </button>
        <button disabled={!dirty || !draft.text.trim()} onClick={() => act(`/api/classes/{id}/nodes/${node.id}`, "PATCH", draft).catch(e => alert(e.message))}
          className="h-9 rounded-full bg-char px-4 text-sm font-bold text-white disabled:opacity-25">
          저장
        </button>
      </div>
    </li>
  );
}

export function BranchPanel({ cls, nodes, act }: { cls: ClassInfo; nodes: Node[]; act: Act }) {
  const [topic, setTopic] = useState(cls.topic);
  const [adding, setAdding] = useState<BranchDraft | null>(null);
  useEffect(() => setTopic(cls.topic), [cls.topic]);
  const branches = nodes.filter(n => n.depth === 1);
  const countUnder = (id: number) => nodes.filter(n => n.branchId === id && n.depth > 1).length;
  const used = new Set(branches.map(b => b.color));
  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={e => { e.preventDefault(); if (topic.trim()) act(`/api/classes/{id}`, "PATCH", { topic }).catch(err => alert(err.message)); }}>
        <label htmlFor="topic" className="text-sm font-bold">대주제</label>
        <div className="mt-1.5 flex gap-2">
          <input id="topic" value={topic} maxLength={40} onChange={e => setTopic(e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl px-3 text-[16px]" />
          <button disabled={topic === cls.topic || !topic.trim()} className="h-11 rounded-xl bg-char px-4 font-bold text-white disabled:opacity-25">저장</button>
        </div>
      </form>
      <div>
        <p className="text-sm font-bold">소주제(가지) {branches.length}/8</p>
        <ul className="mt-2 flex flex-col gap-3">
          {branches.map(b => <BranchRow key={b.id} node={b} act={act} count={countUnder(b.id)} />)}
        </ul>
        {adding ? (
          <div className="mt-3">
            <BranchEditor value={adding} onChange={setAdding} onRemove={() => setAdding(null)} autoFocus />
            <button disabled={!adding.text.trim()} onClick={() => act(`/api/classes/{id}/branches`, "POST", adding).then(() => setAdding(null)).catch(e => alert(e.message))}
              className="mt-2 h-11 w-full rounded-xl bg-char font-bold text-white disabled:opacity-25">가지 더하기</button>
          </div>
        ) : branches.length < 8 && (
          <button onClick={() => setAdding({ text: "", color: Math.max(0, [0, 1, 2, 3, 4, 5, 6, 7].find(i => !used.has(i)) ?? 0), icon: "Sparkles" })}
            className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line font-bold text-ink-2 hover:border-char hover:text-char">
            <Plus size={18} aria-hidden /> 소주제 더하기
          </button>
        )}
      </div>
    </div>
  );
}

export function SettingsPanel({ cls, act }: { cls: ClassInfo; act: Act }) {
  const [name, setName] = useState(cls.name);
  useEffect(() => setName(cls.name), [cls.name]);
  const patch = (body: Record<string, number | boolean>) => act(`/api/classes/{id}`, "PATCH", body).catch(e => alert(e.message));
  return (
    <div className="flex flex-col gap-6">
      <div>
        <span className="block text-sm font-bold">학생 화면의 작성자 이름</span>
        <span className="mb-2 block break-keep text-xs text-ink-3">익명이면 학생들은 누가 썼는지 모르고, 순위도 개수만 보여요. 선생님은 지도 위 「이름 보기」로 언제든 볼 수 있어요.</span>
        <NameModeSwitch anonymous={cls.anonymous} onChange={v => patch({ anonymous: v })} />
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-bold">학생 1명당 아이디어</span>
            <span className="block text-xs text-ink-3">올릴 수 있는 개수</span>
          </span>
          <Stepper big value={cls.ideaLimit} onChange={v => patch({ ideaLimit: v })} min={1} max={50} what="아이디어 개수" />
        </div>
        <div className="flex items-center justify-between gap-3">
          <span>
            <span className="block text-sm font-bold">학생 1명당 지지</span>
            <span className="block text-xs text-ink-3">박수·하트·따봉 합쳐서</span>
          </span>
          <Stepper big value={cls.voteLimit} onChange={v => patch({ voteLimit: v })} min={0} max={50} what="지지 횟수" />
        </div>
        <p className="text-sm text-ink-3">바꾸면 학생 화면에 바로 반영돼요.</p>
      </div>
      <form onSubmit={e => { e.preventDefault(); if (name.trim()) act(`/api/classes/{id}`, "PATCH", { name }).catch(err => alert(err.message)); }}>
        <label htmlFor="cname2" className="text-sm font-bold">반 이름</label>
        <div className="mt-1.5 flex gap-2">
          <input id="cname2" value={name} maxLength={30} onChange={e => setName(e.target.value)} className="h-11 min-w-0 flex-1 rounded-xl px-3 text-[16px]" />
          <button disabled={name === cls.name || !name.trim()} className="h-11 rounded-xl bg-char px-4 font-bold text-white disabled:opacity-25">저장</button>
        </div>
      </form>
      <div className="rounded-2xl bg-paper p-4 text-sm leading-relaxed text-ink-2">
        <p><b className="text-ink">일시정지</b>는 학생 화면을 멈추고 선생님을 보게 해요.</p>
        <p className="mt-1"><b className="text-ink">잠금</b>은 마인드맵을 보기만 하게 해요. 토론할 때 써 보세요.</p>
        <p className="mt-1">학생은 한 반에 30명까지 들어올 수 있어요.</p>
      </div>
    </div>
  );
}
