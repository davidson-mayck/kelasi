import { applyFilter, readFilter } from "@/lib/admin-filters";
import { requireApi } from "@/lib/server/auth";
import { exportRows, toCsv, toXlsx } from "@/lib/server/export";
import { errorResponse } from "@/lib/server/http";
import { adminSchools } from "@/lib/server/schools";

/** CSV / Excel export of the filtered school table (both roles; agents get their départements). */
export async function GET(req: Request) {
  try {
    const u = await requireApi("export");
    const sp = new URL(req.url).searchParams;
    const list = applyFilter(await adminSchools({ departements: u.role === "admin" ? null : u.departements, includeArchived: sp.get("etat") === "archived" }), readFilter(sp));
    const rows = exportRows(list);
    const stamp = new Date().toISOString().slice(0, 10);
    if (sp.get("format") === "xlsx") {
      return new Response(Buffer.from(toXlsx(rows)), {
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="kelasi-etablissements-${stamp}.xlsx"`,
          "Cache-Control": "no-store",
        },
      });
    }
    return new Response(toCsv(rows), {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="kelasi-etablissements-${stamp}.csv"`, "Cache-Control": "no-store" },
    });
  } catch (e) {
    return errorResponse(e);
  }
}
