/**
 * Google Sheets API helper.
 *
 * Authentication is provided by the Replit Google Sheets connector.
 * After the user connects their Google account, the connector code is
 * injected below via getAccessToken().
 *
 * REST API docs: https://developers.google.com/sheets/api/reference/rest
 */

const SHEETS_BASE = "https://sheets.googleapis.com/v4/spreadsheets";

// ─── Connector token ────────────────────────────────────────────────────────
// This function is replaced with the Replit connector snippet once the user
// completes the Google OAuth flow.  Until then it returns null and the export
// endpoint responds with a 503.

let _connectorGetClient: (() => Promise<{ access_token: string }>) | null = null;

export function registerGoogleSheetsConnector(fn: () => Promise<{ access_token: string }>) {
  _connectorGetClient = fn;
}

export async function getAccessToken(): Promise<string | null> {
  if (!_connectorGetClient) return null;
  try {
    const client = await _connectorGetClient();
    return client?.access_token ?? null;
  } catch (err: any) {
    console.error("[google-sheets] Failed to get access token:", err.message);
    return null;
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function sheetsRequest(token: string, method: string, url: string, body?: any) {
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`Google Sheets API error (${res.status}): ${text}`);
  }
  return res.json();
}

// ─── Public API ──────────────────────────────────────────────────────────────

export async function createSpreadsheet(
  token: string,
  title: string,
  sheetTitle: string,
): Promise<{ spreadsheetId: string; url: string }> {
  const body = {
    properties: { title },
    sheets: [{ properties: { title: sheetTitle, index: 0 } }],
  };
  const data: any = await sheetsRequest(token, "POST", SHEETS_BASE, body);
  return {
    spreadsheetId: data.spreadsheetId,
    url: `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}`,
  };
}

export async function ensureSheet(
  token: string,
  spreadsheetId: string,
  sheetTitle: string,
): Promise<void> {
  const meta: any = await sheetsRequest(token, "GET", `${SHEETS_BASE}/${spreadsheetId}?fields=sheets.properties`);
  const exists = meta.sheets?.some((s: any) => s.properties?.title === sheetTitle);
  if (!exists) {
    await sheetsRequest(token, "POST", `${SHEETS_BASE}/${spreadsheetId}:batchUpdate`, {
      requests: [{ addSheet: { properties: { title: sheetTitle } } }],
    });
  }
}

export async function clearAndWriteSheet(
  token: string,
  spreadsheetId: string,
  sheetTitle: string,
  headers: string[],
  rows: any[][],
): Promise<void> {
  const range = `'${sheetTitle}'`;

  await sheetsRequest(token, "POST", `${SHEETS_BASE}/${spreadsheetId}/values/${encodeURIComponent(range)}:clear`);

  const values = [headers, ...rows];
  await sheetsRequest(
    token,
    "PUT",
    `${SHEETS_BASE}/${spreadsheetId}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,
    { range, majorDimension: "ROWS", values },
  );

  const sheetMeta: any = await sheetsRequest(
    token,
    "GET",
    `${SHEETS_BASE}/${spreadsheetId}?fields=sheets.properties`,
  );
  const sheet = sheetMeta.sheets?.find((s: any) => s.properties?.title === sheetTitle);
  const sheetId = sheet?.properties?.sheetId ?? 0;

  await sheetsRequest(token, "POST", `${SHEETS_BASE}/${spreadsheetId}:batchUpdate`, {
    requests: [
      {
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.118, green: 0.227, blue: 0.373 },
              textFormat: { foregroundColor: { red: 1, green: 1, blue: 1 }, bold: true },
            },
          },
          fields: "userEnteredFormat(backgroundColor,textFormat)",
        },
      },
      {
        autoResizeDimensions: {
          dimensions: { sheetId, dimension: "COLUMNS", startIndex: 0, endIndex: headers.length },
        },
      },
    ],
  });
}
