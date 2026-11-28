import { useEffect, useState } from "react";

type ProgressKind = "image" | "video";
type GatewayProgress = {
    status?: string;
    step?: number;
    total?: number;
    percentage?: number;
    elapsed?: number;
    kind?: string | null;
};

/** 生成中进度条：读取本地网关（8190）的实时采样进度。 */
export function GenerationProgress({ kind, color, track, textColor }: {
    kind: ProgressKind;
    color: string;
    track: string;
    textColor: string;
}) {
    const [progress, setProgress] = useState<GatewayProgress | null>(null);
    useEffect(() => {
        let disposed = false;
        const poll = async () => {
            try {
                const response = await fetch("http://127.0.0.1:8190/v1/images/progress", { cache: "no-store" });
                const data = await response.json() as GatewayProgress;
                if (!disposed && (!data.kind || data.kind === kind)) setProgress(data);
            } catch {
                // 网关尚未就绪时静默等待下一次轮询
            }
        };
        void poll();
        const timer = setInterval(poll, 1200);
        return () => { disposed = true; clearInterval(timer); };
    }, [kind]);

    const percentage = Math.min(100, Math.max(0, progress?.percentage ?? 0));
    const step = progress?.step ?? 0;
    const total = progress?.total ?? 0;
    const elapsed = progress?.elapsed ?? 0;
    const detail = progress?.status === "idle"
        ? "正在连接 ComfyUI…"
        : step > 0 && total > 0
            ? `${step}/${total} 步 · 已用 ${elapsed.toFixed(1)}s`
            : `已用 ${elapsed.toFixed(1)}s`;

    return (
        <div className="w-[min(240px,85%)] space-y-1.5" style={{ color: textColor }}>
            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: track }}>
                <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(3, percentage)}%`, background: color }} />
            </div>
            <div className="flex items-center justify-between text-[10px] tracking-wide opacity-80">
                <span className="truncate">{detail}</span>
                <span className="shrink-0 tabular-nums">{percentage}%</span>
            </div>
        </div>
    );
}
