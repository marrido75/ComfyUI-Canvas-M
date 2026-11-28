import { useCallback, useEffect, useRef, useState } from "react";
import { Activity, Trash2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@infinite-canvas/plugin-sdk/ui/popover";
import { canvasThemes } from "@workbench/lib/canvas-theme";
import { useThemeStore } from "@workbench/stores/use-theme-store";

const GATEWAY_ROOT = "http://127.0.0.1:8190";

type Stats = {
    ram: { total: number; free: number; used: number };
    vram: { total: number; free: number; used: number };
    device: string;
    queue: number;
};

function fmt(n: number) {
    return (n / 1e9).toFixed(1);
}

function pct(used: number, total: number) {
    return total > 0 ? Math.round((used / total) * 100) : 0;
}

function barColor(p: number) {
    if (p >= 85) return "#ef4444";
    if (p >= 65) return "#f59e0b";
    return "#22c55e";
}

/** 画布顶栏：内存 / 显存占用显示 + 一键卸载模型、释放显存。 */
export function CanvasResourceMonitor() {
    const theme = canvasThemes[useThemeStore((state) => state.theme)];
    const [stats, setStats] = useState<Stats | null>(null);
    const [cleaning, setCleaning] = useState(false);
    const [error, setError] = useState("");
    const mountedRef = useRef(true);

    const fetchStats = useCallback(async () => {
        try {
            const response = await fetch(`${GATEWAY_ROOT}/system/stats`, {
                cache: "no-store",
                signal: AbortSignal.timeout(5000),
            });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const data = await response.json() as Stats;
            if (mountedRef.current) {
                setStats(data);
                setError("");
            }
        } catch {
            if (mountedRef.current) setError("离线");
        }
    }, []);

    useEffect(() => {
        mountedRef.current = true;
        void fetchStats();
        const timer = window.setInterval(() => void fetchStats(), 5000);
        return () => {
            mountedRef.current = false;
            window.clearInterval(timer);
        };
    }, [fetchStats]);

    const clean = useCallback(async () => {
        if (cleaning) return;
        setCleaning(true);
        try {
            const response = await fetch(`${GATEWAY_ROOT}/system/free`, {
                method: "POST",
                signal: AbortSignal.timeout(30000),
            });
            if (!response.ok) throw new Error("HTTP " + response.status);
            const data = await response.json() as Stats;
            if (mountedRef.current) {
                setStats(data);
                setError("");
            }
        } catch {
            if (mountedRef.current) setError("清理失败");
        } finally {
            if (mountedRef.current) setCleaning(false);
        }
    }, [cleaning]);

    const ramP = stats ? pct(stats.ram.used, stats.ram.total) : 0;
    const vramP = stats ? pct(stats.vram.used, stats.vram.total) : 0;

    return (
        <Popover>
            <PopoverTrigger asChild>
                <button
                    type="button"
                    className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs transition hover:bg-black/5 dark:hover:bg-white/10"
                    style={{ color: theme.node.text }}
                    title="内存 / 显存占用 · 点击查看详情与清理"
                >
                    <Activity className="size-3.5" />
                    {error ? (
                        <span className="opacity-50">{error}</span>
                    ) : stats ? (
                        <span className="flex items-center gap-2 font-mono tabular-nums">
                            <span title="显存">GPU <b style={{ color: barColor(vramP) }}>{vramP}%</b></span>
                            <span className="opacity-30">·</span>
                            <span title="内存">RAM <b style={{ color: barColor(ramP) }}>{ramP}%</b></span>
                        </span>
                    ) : (
                        <span className="opacity-50">…</span>
                    )}
                </button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                sideOffset={6}
                data-canvas-shortcuts-ignore
                className="z-[1000] w-64 space-y-3 rounded-xl border p-3 text-xs shadow-lg"
                style={{ background: theme.toolbar.panel, borderColor: theme.toolbar.border, color: theme.node.text }}
            >
                <div className="flex items-center justify-between font-medium">
                    <span>资源占用</span>
                    <span className="opacity-50">{stats?.device ? String(stats.device).replace(/cuda:0\s*/i, "") : error || ""}</span>
                </div>
                <Metric label="显存 VRAM" used={stats?.vram.used || 0} total={stats?.vram.total || 0} percent={vramP} />
                <Metric label="内存 RAM" used={stats?.ram.used || 0} total={stats?.ram.total || 0} percent={ramP} />
                <div className="flex items-center justify-between border-t pt-2" style={{ borderColor: theme.node.stroke }}>
                    <span className="opacity-60">待处理任务</span>
                    <span>{stats?.queue ?? 0}</span>
                </div>
                <button
                    type="button"
                    disabled={cleaning}
                    onClick={() => void clean()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-md bg-red-600 px-3 py-2 text-xs font-medium text-white transition hover:bg-red-700 disabled:opacity-50"
                >
                    <Trash2 className="size-3.5" />
                    {cleaning ? "清理中…" : "一键清理显存 / 卸载模型"}
                </button>
                <div className="opacity-45">清理会卸载 ComfyUI 已加载的模型并释放显存，下次生成需重新加载（约几十秒）。</div>
            </PopoverContent>
        </Popover>
    );
}

function Metric({ label, used, total, percent }: { label: string; used: number; total: number; percent: number }) {
    return (
        <div className="space-y-1">
            <div className="flex items-center justify-between">
                <span>{label}</span>
                <span className="font-mono tabular-nums opacity-80">{fmt(used)} / {fmt(total)} GB</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(120,113,108,.2)" }}>
                <div className="h-full rounded-full transition-all" style={{ width: `${percent}%`, background: barColor(percent) }} />
            </div>
        </div>
    );
}
