import { definePlugin } from "../api";

export default definePlugin({
    id: "kizu.logger",
    name: "KizuLogger",
    description: "A minimal deleted-message logger.",

    start() {
        console.log("[KizuLogger] Plugin loaded");
    },
});
