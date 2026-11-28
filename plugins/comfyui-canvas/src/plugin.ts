import { contribute, definePlugin } from "@infinite-canvas/plugin-sdk";
import { callScripts, pages } from "@infinite-canvas/plugin-sdk/builtin";
import { contributions } from "./call-scripts";
import { workflowsPage } from "./pages/workflows";

export default definePlugin({
    contributions: [
        ...contributions.map((item) => contribute(callScripts, item)),
        contribute(pages, { id: workflowsPage.id, value: workflowsPage }),
    ],
});
