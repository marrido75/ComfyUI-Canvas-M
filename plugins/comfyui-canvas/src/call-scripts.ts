import { callScripts } from "@infinite-canvas/plugin-sdk/builtin";

/**
 * ComfyUI 网关调用方式。
 *
 * 网关（默认 http://127.0.0.1:8190）对外提供 OpenAI 兼容接口：
 *   POST /v1/images/generations  { model, prompt, n, size, seedMode, seed }
 *   POST /v1/images/edits        multipart image[] + { model, prompt, n, size, seedMode, seed }
 *   POST /v1/videos              { model, prompt, seconds, size, mode }
 *   GET  /v1/videos/{id}         -> { id, status, video_url }
 *   GET  /v1/videos/{id}/content -> MP4
 *
 * model 字段用于选择工作流：image-qwen21 / image-moss / image-moss-krea2 /
 * image-z-image / video-minimax-h3 等（见网关 /v1/models）。
 *
 * 注意：utils.http.url(path) 会自动在渠道 baseUrl 后补 /v1，因此这里传相对路径。
 * 渠道 baseUrl 填 http://127.0.0.1:8190；分组 apiKey 任意占位即可（网关不校验）。
 */

const imageSource = String.raw`async function main(params) {
const { model, prompt, images, options, apiKey, utils, canvasTaskId } = params;
const { size, count, seedMode, seed, outpaint } = options;
const fields = { model: model, prompt: prompt, n: count || 1, response_format: "b64_json" };
if (size) fields.size = size;
if (canvasTaskId) fields.taskId = canvasTaskId;
if (seedMode === "fixed") {
    fields.seedMode = "fixed";
    if (seed !== undefined && seed !== null && String(seed) !== "") fields.seed = String(seed);
}

let data;
if (outpaint && images.length) {
    // 扩图：走网关专用 /images/outpaint 端点（Qwen Image 2.1 外补画板）
    const form = new FormData();
    form.set("model", model);
    form.set("left", String(outpaint.left));
    form.set("right", String(outpaint.right));
    form.set("top", String(outpaint.top));
    form.set("bottom", String(outpaint.bottom));
    form.set("unit", outpaint.unit || "像素");
    form.set("prompt", prompt);
    form.set("n", String(count || 1));
    form.set("response_format", "b64_json");
    if (canvasTaskId) form.set("taskId", canvasTaskId);
    form.set("seedMode", seedMode === "fixed" ? "fixed" : "random");
    if (seedMode === "fixed" && seed !== undefined && seed !== null && String(seed) !== "") form.set("seed", String(seed));
    for (const image of images) {
        form.append("image[]", await utils.toBlob(image), "ref.png");
    }
    data = await utils.request({
        method: "post",
        url: utils.http.url("/images/outpaint"),
        headers: { Authorization: "Bearer " + apiKey },
        data: form,
        timeout: 600000,
    });
} else if (images.length) {
    const form = new FormData();
    form.set("model", model);
    form.set("prompt", prompt);
    form.set("n", String(count || 1));
    if (size) form.set("size", size);
    if (canvasTaskId) form.set("taskId", canvasTaskId);
    form.set("seedMode", seedMode === "fixed" ? "fixed" : "random");
    if (seedMode === "fixed" && seed !== undefined && seed !== null && String(seed) !== "") form.set("seed", String(seed));
    for (const image of images) {
        form.append("image[]", await utils.toBlob(image), "ref.png");
    }
    data = await utils.request({
        method: "post",
        url: utils.http.url("/images/edits"),
        headers: { Authorization: "Bearer " + apiKey },
        data: form,
        timeout: 600000,
    });
} else {
    data = await utils.request({
        method: "post",
        url: utils.http.url("/images/generations"),
        headers: { Authorization: "Bearer " + apiKey },
        data: fields,
        timeout: 600000,
    });
}
if (data.error) {
    const detail = typeof data.error === "string" ? data.error : data.error?.message || "";
    throw new Error(detail ? "ComfyUI 网关生图失败: " + detail : "ComfyUI 网关生图失败");
}
return data.data || data.images || data.results;
}`;

const videoSource = String.raw`async function main(params) {
const { model, prompt, images, videos, taskId, canvasTaskId, options, apiKey, utils } = params;

function unwrap(payload) {
    if (payload.error) {
        const detail = typeof payload.error === "string" ? payload.error : payload.error?.message || "";
        throw new Error(detail ? "ComfyUI 网关视频失败: " + detail : "ComfyUI 网关视频失败");
    }
    return payload;
}

if (taskId) {
    const state = unwrap(await utils.http.get("/videos/" + encodeURIComponent(taskId)));
    if (state.status === "failed" || state.status === "cancelled") {
        return { status: "failed", message: state.error || "视频生成失败" };
    }
    const url = state.video_url || state.url || state.content?.url;
    if (url) {
        return { status: "completed", result: { url: new URL(url, params.utils.http.url("/")).href } };
    }
    if (state.status === "completed") {
        const blob = await utils.http.get("/videos/" + encodeURIComponent(taskId) + "/content", { responseType: "blob" });
        return { status: "completed", result: blob };
    }
    return { status: "pending" };
}

if (options.mode === "upscale" && videos && videos.length) {
    // 视频 2x 放大：上传已有视频到网关 /videos/upscale，复用上面的 taskId 查询分支
    const upForm = new FormData();
    upForm.append("video", await utils.toBlob(videos[0]), "source.mp4");
    if (canvasTaskId) upForm.set("taskId", canvasTaskId);
    const upCreated = unwrap(await utils.request({
        method: "post",
        url: utils.http.url("/videos/upscale"),
        headers: { Authorization: "Bearer " + apiKey },
        data: upForm,
        timeout: 600000,
    }));
    if (!upCreated.id) throw new Error("ComfyUI 网关放大未返回任务 id");
    return { id: upCreated.id };
}

const form = new FormData();
form.set("model", model);
form.set("prompt", prompt);
if (canvasTaskId) form.set("taskId", canvasTaskId);
form.set("seconds", String(options.seconds || 3));
form.set("size", options.size || "864x480");
form.set("mode", options.mode || "t2v");
for (const image of images) {
    form.append("image[]", await utils.toBlob(image), "ref.png");
}
const created = unwrap(await utils.request({
    method: "post",
    url: utils.http.url("/videos"),
    headers: { Authorization: "Bearer " + apiKey },
    data: form,
    timeout: 600000,
}));
if (!created.id) throw new Error("ComfyUI 网关未返回任务 id");
return { id: created.id };
}`;

export const comfyImageScript = {
    name: "ComfyUI 网关生图",
    description: "走本地网关（8190）：Qwen Image 2.1 / MOSS 加速 / Krea2 二采 / Z-Image。支持文生图、图生图、局部重绘。",
    capability: "image" as const,
    source: imageSource,
};

export const comfyVideoScript = {
    name: "ComfyUI 网关视频",
    description: "走本地网关（8190）：MiniMax H3 视频生成，无参考图时为文生图模式，含进度查询与下载。",
    capability: "video" as const,
    source: videoSource,
};

export const contributions = [
    { id: "comfyui-image", value: comfyImageScript },
    { id: "comfyui-video", value: comfyVideoScript },
];
