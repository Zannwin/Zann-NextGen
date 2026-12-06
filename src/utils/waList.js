/**
 * Classic WhatsApp list message (ListMessage SINGLE_SELECT) + biz "list" node.
 * Caller should catch errors and fall back to text.
 */
import { proto, generateWAMessageFromContent } from "baileys";

export async function sendWaList(conn, jid, { header = "", body, footer = "", buttonText, sections }) {
  const content = proto.Message.fromObject({
    listMessage: {
      title: header,
      description: body,
      footerText: footer,
      buttonText,
      listType: proto.Message.ListMessage.ListType.SINGLE_SELECT,
      sections: sections.map((s) => ({
        title: s.title,
        rows: s.rows.map((r) => ({ title: r.title, description: r.description || "", rowId: r.id })),
      })),
    },
  });

  const msg = generateWAMessageFromContent(jid, content, { userJid: conn.user?.id });
  await conn.relayMessage(jid, msg.message, {
    messageId: msg.key.id,
    additionalNodes: [
      { tag: "biz", attrs: {}, content: [{ tag: "list", attrs: { type: "product_list", v: "2" } }] },
    ],
  });
  return msg;
}
