
/*
 * KizuLogger
 * Based on Endcord's GPL-3.0-or-later MessageLogger implementation.
 * Copyright (c) 2026 rootpoi and contributors.
 */

import { instead } from "@lib/api/patcher";
import { findByName } from "@metro";
import { processColor } from "react-native";

import { definePlugin } from "../api";
import { dispatchSoon, getStore, onAction } from "../common";

interface MessageRecord {
    id: string;
    channel_id: string;
    content: string;
    state: string;
    flags: number;
}

interface Log {
    channelId: string;
    guildId?: string;
}

const EPHEMERAL = 1 << 6;
const MESSAGE_ROW = 1;
const ROW_CHANGED = 2;

const logs = new Map<string, Log>();
const changed = new Set<string>();

const RED = processColor("#FF3333") as number;

const plugin = definePlugin({
    id: "kizu.logger",
    name: "KizuLogger",
    description: "Keeps deleted messages visible with red text.",

    start({ cleanup }) {
        const RowManager = findByName("RowManager");

        if (typeof RowManager?.prototype?.generate !== "function") {
            throw new Error("Message rows not found");
        }

        cleanup(
            onAction<{
                id: string;
                channelId: string;
                guildId?: string;
                endcordLocal?: boolean;
            }>("MESSAGE_DELETE", payload => {
                if (payload.endcordLocal) return;

                const record = getStore("MessageStore")
                    ?.getMessage?.(payload.channelId, payload.id) as MessageRecord | undefined;

                if (!record) return;
                if (record.state !== "SENT") return;
                if (record.flags & EPHEMERAL) return;

                if (logs.has(record.id)) return;

                logs.set(record.id, {
                    channelId: payload.channelId,
                    guildId: payload.guildId,
                });

                changed.add(record.id);

                return {
                    type: "MESSAGE_UPDATE",
                    message: {
                        id: record.id,
                        channel_id: record.channel_id,
                    },
                    guildId: payload.guildId,
                };
            }),

            instead(
                "generate",
                RowManager.prototype,
                function (this: any, args: any[], original: Function) {
                    const row = original.apply(this, args);

                    try {
                        const message = row?.type === MESSAGE_ROW
                            ? row.message
                            : undefined;

                        if (!message) return row;

                        if (changed.delete(message.id)) {
                            row.changeType = ROW_CHANGED;
                        }

                        if (logs.has(message.id)) {
                            message.textColor = RED;
                        }
                    } catch (error) {
                        console.error("[KizuLogger] Styling error:", error);
                    }

                    return row;
                }
            ),

            () => {
                const entries = [...logs.entries()];
                logs.clear();
                changed.clear();

                for (const [id, log] of entries) {
                    dispatchSoon({
                        type: "MESSAGE_DELETE",
                        id,
                        channelId: log.channelId,
                        guildId: log.guildId,
                    });
                }
            }
        );
    },
});

export default plugin;
