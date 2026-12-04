function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function printThermalReceipt(receipt, paperWidth = "58mm") {
  if (!receipt) return false;

  const widthCss = paperWidth === "80mm" ? "80mm" : "58mm";
  const fontSize = paperWidth === "80mm" ? "13px" : "11px";
  const dateStr = new Date(receipt.createdAt || Date.now()).toLocaleString(
    "en-IN",
    {
      dateStyle: "medium",
      timeStyle: "short"
    }
  );

  const itemsRows = (receipt.items || [])
    .map((item) => {
      const lineTotal = (Number(item.sellingPrice) || 0) * (Number(item.qty) || 0);
      return `
        <tr>
          <td class="item-name">${escapeHtml(item.name)}</td>
          <td class="qty">${Number(item.qty)}</td>
          <td class="amt">&#8377;${lineTotal.toLocaleString("en-IN")}</td>
        </tr>
      `;
    })
    .join("");

  const paymentLabel = receipt.khataCustomerName
    ? `KHATA (${escapeHtml(receipt.khataCustomerName)})`
    : "PAID";

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Receipt - Taj Enterprises</title>
    <style>
      @page {
        size: ${widthCss} auto;
        margin: 2mm;
      }
      * {
        box-sizing: border-box;
      }
      body {
        width: ${widthCss};
        margin: 0 auto;
        padding: 4mm 3mm;
        font-family: "Courier New", Courier, monospace;
        font-size: ${fontSize};
        line-height: 1.35;
        color: #000000;
        background: #ffffff;
      }
      .center {
        text-align: center;
      }
      .brand {
        font-size: 1.2em;
        font-weight: 700;
        letter-spacing: 0.5px;
      }
      .divider {
        border-top: 1px dashed #000;
        margin: 6px 0;
      }
      .meta {
        font-size: 0.92em;
      }
      table {
        width: 100%;
        border-collapse: collapse;
      }
      th {
        text-align: left;
        border-bottom: 1px dashed #000;
        padding-bottom: 3px;
        font-size: 0.9em;
      }
      td {
        padding: 3px 0;
        vertical-align: top;
      }
      .qty {
        text-align: center;
        width: 18%;
      }
      .amt {
        text-align: right;
        width: 30%;
        white-space: nowrap;
      }
      .total-row {
        display: flex;
        justify-content: space-between;
        font-weight: 700;
        font-size: 1.15em;
        margin-top: 4px;
      }
      .footer {
        margin-top: 8px;
        text-align: center;
        font-size: 0.9em;
      }
    </style>
  </head>
  <body>
    <div class="center">
      <div class="brand">TAJ ENTERPRISES</div>
      <div class="meta">Bakery &amp; Beverages</div>
    </div>
    <div class="divider"></div>
    <div class="meta">
      <div>Date: ${escapeHtml(dateStr)}</div>
      ${receipt.customerName ? `<div>Customer: ${escapeHtml(receipt.customerName)}</div>` : ""}
      <div>Status: ${paymentLabel}</div>
    </div>
    <div class="divider"></div>
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th class="qty">Qty</th>
          <th class="amt">Amt</th>
        </tr>
      </thead>
      <tbody>
        ${itemsRows}
      </tbody>
    </table>
    <div class="divider"></div>
    <div class="total-row">
      <span>TOTAL</span>
      <span>&#8377;${Number(receipt.billTotal || 0).toLocaleString("en-IN")}</span>
    </div>
    <div class="divider"></div>
    <div class="footer">Thank you for your visit!</div>
    <script>
      window.onload = function () {
        window.focus();
        window.print();
      };
    </script>
  </body>
</html>`;

  const printWin = window.open("", "_blank", "width=380,height=640");
  if (!printWin) return false;
  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();
  return true;
}
