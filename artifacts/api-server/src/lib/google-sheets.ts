/**
 * Google Sheets helper — uses the Replit Google Sheets connector for OAuth.
 * Connector: google-sheet  (connection:conn_google-sheet_01KKP5Z75TFGD0RJ6J4N6623KC)
 * Package: googleapis@148.0.0
 *
 * WARNING: Never cache the sheets client — access tokens expire.
 *          Always call getUncachableGoogleSheetClient() fresh per request.
 */

import { google } from "googleapis";

// ─── Replit connector auth ────────────────────────────────────────────────────

let _connectionSettings: any;

async function getAccessToken(): Promise<string> {
  if (
    _connectionSettings?.settings?.expires_at &&
    new Date(_connectionSettings.settings.expires_at).getTime() > Date.now()
  ) {
    return _connectionSettings.settings.access_token;
  }

  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY
    ? "repl " + process.env.REPL_IDENTITY
    : process.env.WEB_REPL_RENEWAL
    ? "depl " + process.env.WEB_REPL_RENEWAL
    : null;

  if (!xReplitToken) {
    throw new Error("X-Replit-Token not found for repl/depl");
  }

  _connectionSettings = await fetch(
    "https://" + hostname + "/api/v2/connection?include_secrets=true&connector_names=google-sheet",
    {
      headers: {
        Accept: "application/json",
        "X-Replit-Token": xReplitToken,
      },
    },
  )
    .then(res => res.json())
    .then(data => data.items?.[0]);

  const accessToken =
    _connectionSettings?.settings?.access_token ||
    _connectionSettings?.settings?.oauth?.credentials?.access_token;

  if (!_connectionSettings || !accessToken) {
    throw new Error("Google Sheet not connected");
  }
  return accessToken;
}

async function getUncachableGoogleSheetClient() {
  const accessToken = await getAccessToken();
  const oauth2Client = new google.auth.OAuth2();
  oauth2Client.setCredentials({ access_token: accessToken });
  return google.sheets({ version: "v4", auth: oauth2Client });
}

// ─── Public check ─────────────────────────────────────────────────────────────

export async function isGoogleSheetsConnected(): Promise<boolean> {
  try {
    await getAccessToken();
    return true;
  } catch {
    return false;
  }
}

// ─── Spreadsheet helpers ──────────────────────────────────────────────────────

export async function createSpreadsheet(
  title: string,
  sheetTitle: string,
): Promise<{ spreadsheetId: string; url: string }> {
  const sheets = await getUncachableGoogleSheetClient();
  const res = await sheets.spreadsheets.create({
    requestBody: {
      properties: { title },
      sheets: [{ properties: { title: sheetTitle, index: 0 } }],
    },
  });
  const id = res.data.spreadsheetId!;
  return { spreadsheetId: id, url: `https://docs.google.com/spreadsheets/d/${id}` };
}

export async function ensureSheet(spreadsheetId: string, sheetTitle: string): Promise<void> {
  const sheets = await getUncachableGoogleSheetClient();
  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties",
  });
  const exists = meta.data.sheets?.some(s => s.properties?.title === sheetTitle);
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: sheetTitle } } }],
      },
    });
  }
}

export async function clearAndWriteSheet(
  spreadsheetId: string,
  sheetTitle: string,
  headers: string[],
  rows: any[][],
): Promise<void> {
  const sheets = await getUncachableGoogleSheetClient();
  const range = `'${sheetTitle}'`;

  await sheets.spreadsheets.values.clear({ spreadsheetId, range });

  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range,
    valueInputOption: "RAW",
    requestBody: {
      range,
      majorDimension: "ROWS",
      values: [headers, ...rows],
    },
  });

  const metaRes = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties",
  });
  const sheetId = metaRes.data.sheets?.find(s => s.properties?.title === sheetTitle)?.properties?.sheetId ?? 0;

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: {
      requests: [
        {
          repeatCell: {
            range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.118, green: 0.227, blue: 0.373 },
                textFormat: {
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                  bold: true,
                },
              },
            },
            fields: "userEnteredFormat(backgroundColor,textFormat)",
          },
        },
        {
          autoResizeDimensions: {
            dimensions: {
              sheetId,
              dimension: "COLUMNS",
              startIndex: 0,
              endIndex: headers.length,
            },
          },
        },
      ],
    },
  });
}
