import { IdleResetController } from "./idle-reset-controller";

// Wraps every screen under /kiosk/[slug] so the idle-reset timer (Task 6)
// covers the whole customer flow — start, choice, menu, item detail,
// basket, checkout, confirmation — from a single mount point instead of
// being duplicated per page.
export default async function KioskSlugLayout(
  props: LayoutProps<"/kiosk/[slug]">
) {
  const { slug } = await props.params;

  return (
    <>
      <IdleResetController slug={slug} />
      {props.children}
    </>
  );
}
