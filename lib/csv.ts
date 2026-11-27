export interface CatalogPreviewRow {
  barcode: string;
  price: number | null;
  stock_qty: number | null;
  error: string | null;
}

export function parseCatalogCsv(text: string): CatalogPreviewRow[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return [];

  const first = lines[0]?.toLowerCase() ?? "";
  const body = first.includes("barcode") ? lines.slice(1) : lines;

  return body.map((line) => {
    const cells = line.split(",").map((cell) => cell.trim());
    const barcode = (cells[0] ?? "").replace(/\D/g, "");
    const price = Number(cells[1] ?? "");
    const stock = Number(cells[2] ?? "");
    let error: string | null = null;
    if (!/^\d{13}$/.test(barcode)) error = "Barcode must be 13 digits";
    else if (cells[1] === undefined || cells[1] === "" || !Number.isFinite(price) || price < 0) {
      error = "Price is invalid";
    } else if (cells[2] === undefined || cells[2] === "" || !Number.isInteger(stock) || stock < 0) {
      error = "Stock must be a whole number";
    }
    return {
      barcode,
      price: Number.isFinite(price) ? price : null,
      stock_qty: Number.isFinite(stock) ? stock : null,
      error,
    };
  });
}
