import { useCallback, useEffect, useState } from "react";
import type { PluginPage } from "@infinite-canvas/plugin-sdk";

const GATEWAY = "http://127.0.0.1:8190";

type WorkflowModel = {
    role: string;
    file: string;
    sizeBytes?: number;
    installed: boolean;
    localSize?: number;
    partial?: boolean;
    repo?: string;
    remotePath?: string;
};

type WorkflowEntry = {
    id: string;
    name: string;
    nameEn?: string;
    description?: string;
    status: "existing" | "available";
    workflowInstalled?: boolean;
    workflowFile?: string;
    models: WorkflowModel[];
    installedCount: number;
    totalCount: number;
    allInstalled: boolean;
};

type WorkflowList = {
    workflows: WorkflowEntry[];
    comfyDir: string;
    comfyDirValid: boolean;
};

function formatSize(bytes?: number): string {
    if (!bytes || bytes <= 0) return "—";
    if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
    if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(0)} MB`;
    return `${(bytes / 1024).toFixed(0)} KB`;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${GATEWAY}${path}`, init);
    if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(`网关请求失败 (${res.status}) ${text.slice(0, 200)}`);
    }
    return res.json() as Promise<T>;
}

export const workflowsPage: PluginPage = {
    id: "comfyui-workflows",
    title: "ComfyUI 工作流",
    navigation: true,
    Content: function WorkflowsContent() {
        const [data, setData] = useState<WorkflowList | null>(null);
        const [error, setError] = useState("");
        const [busy, setBusy] = useState<string | null>(null);
        const [notice, setNotice] = useState("");
        const [upscaleUrl, setUpscaleUrl] = useState("");

        const load = useCallback(async () => {
            setError("");
            try {
                setData(await api<WorkflowList>("/v1/workflows"));
            } catch (e) {
                setError(e instanceof Error ? e.message : String(e));
            }
        }, []);

        useEffect(() => { void load(); }, [load]);

        const install = async (entry: WorkflowEntry) => {
            setBusy(entry.id);
            setNotice("");
            try {
                await api("/v1/workflows/install", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ workflowUrl: entry.workflowFile || "", workflowFile: entry.workflowFile || "" }),
                });
                setNotice(`已安装：${entry.name}`);
                await load();
            } catch (e) {
                setNotice(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy(null);
            }
        };

        const download = async (model: WorkflowModel) => {
            if (!model.repo || !model.remotePath) {
                setNotice("该模型没有配置下载源");
                return;
            }
            setBusy(model.file);
            setNotice("");
            try {
                await api("/v1/models/download", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ file: model.file, repo: model.repo, remotePath: model.remotePath, sizeBytes: model.sizeBytes }),
                });
                setNotice(`已开始下载：${model.file}`);
            } catch (e) {
                setNotice(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy(null);
            }
        };

        const freeMemory = async () => {
            setBusy("free");
            try {
                await api("/system/free", { method: "POST" });
                setNotice("已清理显存");
            } catch (e) {
                setNotice(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy(null);
            }
        };

        const upscaleVideo = async (file: File) => {
            setBusy("upscale");
            setNotice("");
            try {
                const form = new FormData();
                form.append("video", file, file.name);
                const created = await api<{ id: string }>("/v1/videos/upscale", { method: "POST", body: form });
                setNotice(`放大任务已提交：${created.id}（约 20 秒）`);
                // 轮询任务状态，完成后给出下载链接
                const poll = async () => {
                    for (let i = 0; i < 60; i++) {
                        await new Promise((r) => setTimeout(r, 2000));
                        const state = await api<{ status: string; video_url?: string; error?: string }>(`/v1/videos/${created.id}`);
                        if (state.status === "completed") {
                            setNotice("放大完成");
                            setUpscaleUrl(`${GATEWAY}${state.video_url || ""}`);
                            return;
                        }
                        if (state.status === "failed") {
                            setNotice(`放大失败：${state.error || "未知错误"}`);
                            return;
                        }
                    }
                    setNotice("放大超时，请到网关日志查看");
                };
                void poll();
            } catch (e) {
                setNotice(e instanceof Error ? e.message : String(e));
            } finally {
                setBusy(null);
            }
        };

        return (
            <div style={{ padding: 24, maxWidth: 960, margin: "0 auto", lineHeight: 1.6 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                    <div>
                        <h2 style={{ margin: 0, fontSize: 20 }}>ComfyUI 工作流</h2>
                        <p style={{ margin: "6px 0 0", opacity: 0.7, fontSize: 13 }}>
                            网关 {GATEWAY} · {data?.comfyDirValid ? "ComfyUI 目录正常" : "ComfyUI 目录未就绪"}
                        </p>
                    </div>
                    <div style={{ display: "flex", gap: 8 }}>
                        <button onClick={() => void load()} disabled={!!busy}>刷新</button>
                        <button onClick={() => void freeMemory()} disabled={!!busy}>清理显存</button>
                    </div>
                </div>

                {notice && <p style={{ padding: "8px 12px", borderRadius: 8, background: "rgba(127,127,127,.12)", fontSize: 13 }}>{notice}</p>}
                {upscaleUrl && <p style={{ fontSize: 13 }}><a href={upscaleUrl} target="_blank" rel="noreferrer">下载 2x 视频</a></p>}
                {error && <p style={{ padding: "8px 12px", borderRadius: 8, background: "rgba(220,60,60,.12)", color: "#c33", fontSize: 13 }}>{error}</p>}

                {!data && !error && <p style={{ opacity: 0.7 }}>正在读取网关工作流…</p>}

                <div style={{ border: "1px solid rgba(127,127,127,.25)", borderRadius: 12, padding: 16, marginTop: 16 }}>
                    <strong>视频 2x 放大（RelayVSR）</strong>
                    <p style={{ margin: "6px 0 12px", opacity: 0.7, fontSize: 13 }}>
                        上传 MP4，走网关 RelayVSR 放大到 2 倍分辨率（864×480 → 1728×960，约 20 秒）。需先安装放大工作流模型。
                    </p>
                    <input
                        type="file"
                        accept="video/*"
                        disabled={!!busy}
                        onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) void upscaleVideo(file);
                            e.target.value = "";
                        }}
                    />
                </div>

                <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
                    {(data?.workflows || []).map((entry) => (
                        <div key={entry.id} style={{ border: "1px solid rgba(127,127,127,.25)", borderRadius: 12, padding: 16 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                                <div>
                                    <strong>{entry.name}</strong>
                                    <span style={{ marginLeft: 8, opacity: 0.65, fontSize: 12 }}>
                                        {entry.installedCount}/{entry.totalCount} 模型 · {entry.allInstalled ? "就绪" : "待安装"}
                                    </span>
                                </div>
                                {!entry.allInstalled && entry.workflowFile && (
                                    <button onClick={() => void install(entry)} disabled={!!busy}>
                                        {busy === entry.id ? "安装中…" : "安装工作流"}
                                    </button>
                                )}
                            </div>
                            {entry.description && <p style={{ margin: "8px 0", opacity: 0.75, fontSize: 13 }}>{entry.description}</p>}
                            <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
                                {entry.models.map((m) => (
                                    <div key={m.file} style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12 }}>
                                        <span>{m.role || "模型"} · {m.file} <span style={{ opacity: 0.6 }}>({formatSize(m.sizeBytes)})</span></span>
                                        {m.installed && !m.partial ? (
                                            <span style={{ color: "#1d9e75" }}>已安装</span>
                                        ) : (
                                            <button onClick={() => void download(m)} disabled={!!busy}>
                                                {busy === m.file ? "下载中…" : m.partial ? "续传" : "下载"}
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    },
};
