// Outcome notices for the promotion screens; the page renders them like the Seller Ads banner.
export type Notice = { kind: "ok" | "error"; text: string };

let listener: ((notice: Notice) => void) | null = null;
export const onNotice = (next: ((notice: Notice) => void) | null) => {
  listener = next;
};

export const toast = {
  success: (text: string) => listener?.({ kind: "ok", text }),
  error: (text: string) => listener?.({ kind: "error", text }),
};
