import Link from "next/link";
import { requireAdminRestaurant } from "@/lib/admin-restaurant-server";
import { OrdersBoard } from "./orders-board";

// Ordrer page (Task 10 brief part 1). All fetching/polling happens
// client-side in OrdersBoard (needs interactive date/status filters and a
// 30s poll) — this Server Component only resolves which restaurant the
// signed-in admin is scoped to, same requireAdminRestaurant used by the
// menu pages and the settings page.
export default async function AdminOrdersPage() {
  const { restaurantId, restaurantName } = await requireAdminRestaurant();

  return (
    <div className="flex flex-1 flex-col">
      <div className="px-8 pt-8">
        <Link href="/admin" className="text-sm text-zinc-500 hover:underline dark:text-zinc-400">
          ← {restaurantName}
        </Link>
        <h1 className="text-2xl font-semibold">Ordrer</h1>
      </div>
      <OrdersBoard restaurantId={restaurantId} />
    </div>
  );
}
