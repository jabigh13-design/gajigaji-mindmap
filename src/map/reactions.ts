// 지지 반응 세 가지. 그림은 Microsoft Fluent Emoji(MIT, public/reactions/LICENSE.txt).
export const REACTIONS = ["clap", "heart", "thumb"] as const;
export type Reaction = (typeof REACTIONS)[number];
export type Reactions = Record<Reaction, number>;

export const REACTION_META: Record<Reaction, { label: string; src: string; color: string; soft: string; ink: string }> = {
  clap: { label: "박수", src: "/reactions/clap.svg", color: "#FFB71A", soft: "#FFF3D6", ink: "#9A6200" },
  heart: { label: "하트", src: "/reactions/heart.svg", color: "#FF5E7E", soft: "#FFE6EC", ink: "#C21F4A" },
  thumb: { label: "따봉", src: "/reactions/thumb.svg", color: "#3C9DFF", soft: "#E3F1FF", ink: "#1D5FB8" },
};

export const isReaction = (v: unknown): v is Reaction => typeof v === "string" && (REACTIONS as readonly string[]).includes(v);

/** 많이 받은 순서(같으면 박수·하트·따봉 순). 0개는 뺀다. */
export const topReactions = (r: Reactions) => REACTIONS.filter(k => r[k] > 0).sort((a, b) => r[b] - r[a]);
