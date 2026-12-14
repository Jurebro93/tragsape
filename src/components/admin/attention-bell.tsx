import { attentionItems, recentItems } from "@/lib/admin-dashboard";
import { plural } from "@/lib/text";
import { adminPanel } from "@/messages/hr/admin-panel";
import { loadAttention } from "@/server/admin/attention";
import { AttentionMenu, type AttentionLink } from "./attention-menu";

const t = adminPanel.overview.attention;

/** Obavijesti u zaglavlju admina: broj stvari koje čekaju i poveznice do njih, na svakoj stranici. */
export async function AttentionBell() {
  let action: AttentionLink[];
  let recent: AttentionLink[];
  let count: number;
  try {
    const numbers = await loadAttention();
    const waiting = attentionItems(numbers);
    count = waiting.reduce((sum, item) => sum + item.count, 0);
    action = waiting.map((item) => ({ href: item.href, label: plural(item.count, t.items[item.key]) }));
    recent = recentItems(numbers).map((item) => ({ href: item.href, label: plural(item.count, t.recent[item.key]) }));
  } catch (error) {
    console.error(error);
    return <AttentionMenu label={t.bell} count={null} action={[]} recent={[]} texts={{ actionTitle: t.title, recentTitle: t.recentTitle, none: t.failed }} />;
  }
  return (
    <AttentionMenu
      label={t.bell}
      count={count}
      countLabel={count > 0 ? plural(count, t.bellCount) : undefined}
      action={action}
      recent={recent}
      texts={{ actionTitle: t.title, recentTitle: t.recentTitle, none: t.none }}
    />
  );
}
