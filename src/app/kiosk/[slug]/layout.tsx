import { IdleResetController } from "./idle-reset-controller";
import { KioskDeviceGate } from "./device-gate";
import { BasketSheet } from "./basket-sheet";

// Wraps every screen under /kiosk/[slug] so the idle-reset timer (Task 6)
// covers the whole customer flow — start, choice, menu, item detail,
// basket, checkout, confirmation — from a single mount point instead of
// being duplicated per page. Task 11: also gates the whole tree behind
// device pairing — an unpaired kiosk shows the pairing screen instead of
// any customer-facing content.
export default async function KioskSlugLayout(
  props: LayoutProps<"/kiosk/[slug]">
) {
  const { slug } = await props.params;

  return (
    <KioskDeviceGate slug={slug}>
      <IdleResetController slug={slug} />
      {props.children}
      <BasketSheet slug={slug} />
    </KioskDeviceGate>
  );
}
