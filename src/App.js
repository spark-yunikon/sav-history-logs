import React, { useState } from "react";
import {
  Upload,
  Download,
  CheckCircle,
  AlertCircle,
  Loader2,
  Send,
  Settings,
  FileText,
  Filter,
  Database,
} from "lucide-react";
import * as XLSX from "xlsx";

export default function WorkflowAutomationApp() {
  const [newLogFile, setNewLogFile] = useState(null);
  const [existingLogFile, setExistingLogFile] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState("");
  const [filteredData, setFilteredData] = useState([]);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({ total: 0, existing: 0, new: 0 });
  const [googleScriptUrl, setGoogleScriptUrl] = useState("");
  const [sending, setSending] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const handleNewLogUpload = async (e) => {
    const uploadedFile = e.target.files[0];
    if (!uploadedFile) return;
    setNewLogFile(uploadedFile);
    setError("");
    setStatus("");
    setFilteredData([]);
    setStats({ total: 0, existing: 0, new: 0 });
  };

  const handleExistingLogUpload = async (e) => {
    const uploadedFile = e.target.files[0];
    if (!uploadedFile) return;
    setExistingLogFile(uploadedFile);
    setError("");
    setStatus("");
    setFilteredData([]);
    setStats({ total: 0, existing: 0, new: 0 });
  };

  const processWorkflow = async () => {
    if (!newLogFile) {
      setError("Please upload a new log file first.");
      return;
    }
    setProcessing(true);
    setStatus("Reading files...");
    setError("");

    try {
      setStatus("Reading new log file...");
      const newArrayBuffer = await newLogFile.arrayBuffer();
      const newWorkbook = XLSX.read(newArrayBuffer, {
        type: "array",
        codepage: 65001,
      });
      const newSheet = newWorkbook.Sheets[newWorkbook.SheetNames[0]];
      const newDataArray = XLSX.utils.sheet_to_json(newSheet, {
        header: 1,
        defval: "",
      });
      const newHeaders = newDataArray[0];
      const newDataRows = newDataArray.slice(1);
      setStatus(`Found ${newDataRows.length} new logs. Filtering...`);

      const newFiltered = [];
      const columnsToExtract = [0, 5, 7, 8, 10, 11];
      // const columnsToExtract = [0, 5, 7, 8, 9, 10, 11];
      const customHeaders = [
        "Date (UTC)",
        "Message Key",
        "User Login",
        "User Roles",
        // "Header Message",
        "Details",
        "Occasions",
      ];

      for (let i = 0; i < newDataRows.length; i++) {
        const row = newDataRows[i];
        const columnH = String(row[7] || "").trim();
        const columnK = String(row[10] || "").toLowerCase();
        const isCorrectUser =
          columnH === "MHeiniger" || columnH === "IHeiniger";
        const isProductUpdate = columnK.includes("updated product");

        if (isCorrectUser && isProductUpdate) {
          const rowObj = {};
          columnsToExtract.forEach((colIdx, i) => {
            let value = row[colIdx] || "";
            if (colIdx === 0 && typeof value === "number") {
              const excelEpoch = new Date(1899, 11, 30);
              const date = new Date(excelEpoch.getTime() + value * 86400000);
              value =
                date.toISOString().split("T")[0] +
                " " +
                date.toTimeString().split(" ")[0];
            }
            rowObj[customHeaders[i]] = String(value).trim();
          });
          newFiltered.push(rowObj);
        }
      }

      let finalFiltered = newFiltered;
      let existingCount = 0;

      if (existingLogFile) {
        setStatus("Comparing with existing logs...");
        const existingArrayBuffer = await existingLogFile.arrayBuffer();
        const existingWorkbook = XLSX.read(existingArrayBuffer, {
          type: "array",
          codepage: 65001,
        });
        const existingSheet =
          existingWorkbook.Sheets[existingWorkbook.SheetNames[0]];
        const existingDataArray = XLSX.utils.sheet_to_json(existingSheet, {
          header: 1,
          defval: "",
        });
        const existingDataRows = existingDataArray.slice(1);
        const existingLogs = new Set();

        for (let i = 0; i < existingDataRows.length; i++) {
          const row = existingDataRows[i];
          let timestamp = row[0] || "";
          if (typeof timestamp === "number") {
            const excelEpoch = new Date(1899, 11, 30);
            const date = new Date(excelEpoch.getTime() + timestamp * 86400000);
            timestamp =
              date.toISOString().split("T")[0] +
              " " +
              date.toTimeString().split(" ")[0];
          }
          timestamp = String(timestamp).trim();
          const action = String(row[10] || "").trim();
          const identifier = `${timestamp}|${action}`;
          existingLogs.add(identifier);
        }

        finalFiltered = newFiltered.filter((row) => {
          const timestamp = String(row["Date (UTC)"] || "").trim();
          const action = String(row["Details"] || "").trim();
          const identifier = `${timestamp}|${action}`;
          const exists = existingLogs.has(identifier);
          if (exists) existingCount++;
          return !exists;
        });

        setStats({
          total: newFiltered.length,
          existing: existingCount,
          new: finalFiltered.length,
        });
        setStatus(
          `Comparison complete: ${existingCount} existing logs found, ${finalFiltered.length} new logs detected.`
        );
      } else {
        setStats({
          total: newFiltered.length,
          existing: 0,
          new: newFiltered.length,
        });
        setStatus(
          `Filtering complete: Found ${finalFiltered.length} new product updates.`
        );
      }

      setFilteredData(finalFiltered);
      if (finalFiltered.length === 0 && newFiltered.length === 0) {
        setError(
          'No matching data found. Please verify that column H contains "MHeiniger" or "IHeiniger" and column K contains "Updated product".'
        );
      } else if (finalFiltered.length === 0 && newFiltered.length > 0) {
        setError(
          "All logs already exist in the current spreadsheet. No new logs to add."
        );
      }
    } catch (err) {
      setError(`Error: ${err.message}`);
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  const sendToGoogleSheets = async () => {
    if (filteredData.length === 0) {
      setError("No data to send to Google Sheets.");
      return;
    }
    if (!googleScriptUrl) {
      setError("Please set Google Apps Script URL first (click Settings).");
      return;
    }
    setSending(true);
    setStatus("Sending data to Google Sheets...");
    setError("");

    try {
      const sortedData = [...filteredData].sort((a, b) => {
        const dateA = new Date(a["Date (UTC)"] || 0);
        const dateB = new Date(b["Date (UTC)"] || 0);
        return dateA - dateB;
      });
      const headers = Object.keys(sortedData[0]);
      const rows = sortedData.map((row) => {
        return headers.map((header) => {
          const value = row[header];
          return value !== undefined && value !== null ? String(value) : "";
        });
      });
      await fetch(googleScriptUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ headers: headers, rows: rows }),
      });
      setStatus(
        `✅ Successfully added ${filteredData.length} new logs to Google Sheets!`
      );
    } catch (err) {
      setError(`Failed to send to Google Sheets: ${err.message}`);
      console.error(err);
    } finally {
      setSending(false);
    }
  };

  const downloadResult = () => {
    if (filteredData.length === 0) {
      setError("No data to download.");
      return;
    }
    const sortedData = [...filteredData].sort((a, b) => {
      const dateA = new Date(a["Date (UTC)"] || 0);
      const dateB = new Date(b["Date (UTC)"] || 0);
      return dateB - dateA;
    });
    const worksheet = XLSX.utils.json_to_sheet(sortedData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "New Updates");
    const timestamp = new Date().toISOString().split("T")[0];
    XLSX.writeFile(workbook, `new_updates_${timestamp}.xlsx`);
    setStatus("File downloaded successfully!");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-100 p-4 sm:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="bg-white rounded-3xl shadow-2xl overflow-hidden">
          <div className="bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 p-8 text-white">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="bg-white bg-opacity-20 p-3 rounded-xl">
                  <FileText className="w-8 h-8" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold">Log Comparison Tool</h1>
                  <p className="text-blue-100 text-sm mt-1">
                    Compare logs, remove duplicates, sync to Google Sheets
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSettings(!showSettings)}
                className="bg-white bg-opacity-20 hover:bg-opacity-30 p-3 rounded-xl transition-all"
                title="Settings"
              >
                <Settings className="w-6 h-6" />
              </button>
            </div>
          </div>

          <div className="p-8">
            {showSettings && (
              <div className="mb-8 p-6 bg-gradient-to-br from-amber-50 to-orange-50 border-2 border-amber-200 rounded-2xl">
                <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2 text-lg">
                  <Settings className="w-5 h-5 text-amber-600" />
                  Google Apps Script Configuration
                </h3>
                <div className="mb-4">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Apps Script Web App URL
                  </label>
                  <input
                    type="text"
                    value={googleScriptUrl}
                    onChange={(e) => setGoogleScriptUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/YOUR_SCRIPT_ID/exec"
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all"
                  />
                </div>
                <div className="text-xs text-gray-600 space-y-2 bg-white bg-opacity-50 p-4 rounded-xl">
                  <p className="font-semibold text-sm text-gray-800">
                    📝 Setup Instructions:
                  </p>
                  <ol className="list-decimal list-inside space-y-1 ml-2">
                    <li>Open Google Sheets → Extensions → Apps Script</li>
                    <li>Copy and paste the code below</li>
                    <li>Deploy → New deployment → Deploy as web app</li>
                    <li>Copy the generated URL and paste it above</li>
                  </ol>
                </div>
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm font-semibold text-indigo-600 hover:text-indigo-800">
                    View Apps Script Code
                  </summary>
                  <pre className="mt-3 p-4 bg-gray-900 text-green-400 rounded-xl text-xs overflow-x-auto">{`function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName('Sheet1');
    
    if (sheet.getLastRow() === 0 && data.headers) {
      sheet.appendRow(data.headers);
    }
    
    data.rows.forEach(row => {
      sheet.appendRow(row);
    });
    
    return ContentService.createTextOutput(
      JSON.stringify({ success: true, count: data.rows.length })
    ).setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(
      JSON.stringify({ success: false, error: error.toString() })
    ).setMimeType(ContentService.MimeType.JSON);
  }
}`}</pre>
                </details>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-6 mb-8">
              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                  <div className="bg-indigo-100 p-1.5 rounded-lg">
                    <Upload className="w-4 h-4 text-indigo-600" />
                  </div>
                  1. New Log File (Required)
                </label>
                <label className="block cursor-pointer group">
                  <div className="border-2 border-dashed border-indigo-300 rounded-2xl p-8 hover:border-indigo-500 hover:bg-indigo-50 transition-all bg-gradient-to-br from-indigo-50 from-opacity-50 to-blue-50 to-opacity-50 group-hover:shadow-lg">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="bg-indigo-100 p-4 rounded-full group-hover:scale-110 transition-transform">
                        <FileText className="w-8 h-8 text-indigo-600" />
                      </div>
                      <span className="text-gray-700 font-medium text-center">
                        {newLogFile
                          ? newLogFile.name
                          : "Click to select new log file"}
                      </span>
                      <span className="text-xs text-gray-500">
                        XLSX, XLS, CSV
                      </span>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleNewLogUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                  <div className="bg-green-100 p-1.5 rounded-lg">
                    <Database className="w-4 h-4 text-green-600" />
                  </div>
                  2. Existing Log (Optional)
                </label>
                <label className="block cursor-pointer group">
                  <div className="border-2 border-dashed border-gray-300 rounded-2xl p-8 hover:border-green-500 hover:bg-green-50 transition-all bg-gradient-to-br from-gray-50 to-green-50 to-opacity-30 group-hover:shadow-lg">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="bg-gray-200 p-4 rounded-full group-hover:scale-110 transition-transform group-hover:bg-green-100">
                        <Database className="w-8 h-8 text-gray-500 group-hover:text-green-600" />
                      </div>
                      <span className="text-gray-600 font-medium text-center">
                        {existingLogFile
                          ? existingLogFile.name
                          : "Click to select existing log"}
                      </span>
                      <span className="text-xs text-gray-500">
                        For duplicate removal
                      </span>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleExistingLogUpload}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="mb-8">
              <label className="flex items-center gap-2 text-sm font-semibold text-gray-700 mb-3">
                <div className="bg-purple-100 p-1.5 rounded-lg">
                  <Filter className="w-4 h-4 text-purple-600" />
                </div>
                3. Compare & Filter
              </label>
              <button
                onClick={processWorkflow}
                disabled={!newLogFile || processing}
                className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 text-white py-4 px-8 rounded-2xl font-semibold hover:from-indigo-700 hover:to-blue-700 disabled:from-gray-300 disabled:to-gray-400 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3 shadow-lg hover:shadow-xl"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin" />
                    Processing...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-6 h-6" />
                    {existingLogFile
                      ? "Start Comparison & Filtering"
                      : "Start Filtering"}
                  </>
                )}
              </button>
            </div>

            {stats.total > 0 && (
              <div className="mb-8 p-6 bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 border-2 border-indigo-200 rounded-2xl">
                <h3 className="font-bold text-indigo-900 mb-4 text-lg">
                  Processing Results
                </h3>
                <div className="grid grid-cols-3 gap-6">
                  <div className="text-center bg-white bg-opacity-70 rounded-xl p-4">
                    <p className="text-3xl font-bold text-gray-800 mb-1">
                      {stats.total}
                    </p>
                    <p className="text-xs text-gray-600 font-medium">
                      Total Filtered
                    </p>
                  </div>
                  <div className="text-center bg-white bg-opacity-70 rounded-xl p-4">
                    <p className="text-3xl font-bold text-orange-600 mb-1">
                      {stats.existing}
                    </p>
                    <p className="text-xs text-gray-600 font-medium">
                      Existing Logs
                    </p>
                  </div>
                  <div className="text-center bg-white bg-opacity-70 rounded-xl p-4">
                    <p className="text-3xl font-bold text-green-600 mb-1">
                      {stats.new}
                    </p>
                    <p className="text-xs text-gray-600 font-medium">
                      New Logs
                    </p>
                  </div>
                </div>
              </div>
            )}

            {status && (
              <div className="mb-6 p-4 bg-blue-50 border-l-4 border-blue-500 rounded-xl flex items-start gap-3">
                <CheckCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <p className="text-blue-800 text-sm font-medium">{status}</p>
              </div>
            )}

            {error && (
              <div className="mb-6 p-4 bg-red-50 border-l-4 border-red-500 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
                <p className="text-red-800 text-sm font-medium">{error}</p>
              </div>
            )}

            {filteredData.length > 0 && (
              <>
                <div className="space-y-4 mb-8">
                  <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                    <div className="bg-green-100 p-1.5 rounded-lg">
                      <Send className="w-4 h-4 text-green-600" />
                    </div>
                    4. Save Results
                  </label>
                  <div className="grid md:grid-cols-2 gap-4">
                    <button
                      onClick={sendToGoogleSheets}
                      disabled={sending}
                      className="bg-gradient-to-r from-blue-600 to-cyan-600 text-white py-4 px-6 rounded-2xl font-semibold hover:from-blue-700 hover:to-cyan-700 disabled:from-gray-300 disabled:to-gray-400 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-3 shadow-lg hover:shadow-xl"
                    >
                      {sending ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          Sending...
                        </>
                      ) : (
                        <>
                          <Send className="w-5 h-5" />
                          Add to Google Sheets
                        </>
                      )}
                    </button>
                    <button
                      onClick={downloadResult}
                      className="bg-gradient-to-r from-green-600 to-emerald-600 text-white py-4 px-6 rounded-2xl font-semibold hover:from-green-700 hover:to-emerald-700 transition-all flex items-center justify-center gap-3 shadow-lg hover:shadow-xl"
                    >
                      <Download className="w-5 h-5" />
                      Download Excel
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 text-center font-medium bg-gray-50 py-2 rounded-xl">
                    {filteredData.length} new items ready
                  </p>
                </div>

                <div className="mt-8">
                  <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <div className="bg-indigo-100 p-2 rounded-lg">
                      <FileText className="w-5 h-5 text-indigo-600" />
                    </div>
                    New Logs Preview
                  </h3>
                  <div className="overflow-hidden border-2 border-gray-200 rounded-2xl shadow-lg">
                    <div className="overflow-x-auto max-h-96 overflow-y-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gradient-to-r from-gray-50 to-gray-100 sticky top-0">
                          <tr>
                            <th className="px-6 py-4 text-left text-xs font-bold text-gray-600 uppercase tracking-wider border-r border-gray-200">
                              #
                            </th>
                            {Object.keys(filteredData[0]).map((key) => (
                              <th
                                key={key}
                                className="px-6 py-4 text-left text-xs font-bold text-gray-600 uppercase tracking-wider whitespace-nowrap border-r border-gray-200 last:border-r-0"
                              >
                                {key}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {filteredData.map((row, idx) => (
                            <tr
                              key={idx}
                              className="hover:bg-blue-50 transition-colors"
                            >
                              <td className="px-6 py-4 text-sm text-gray-500 font-bold border-r border-gray-200">
                                {idx + 1}
                              </td>
                              {Object.values(row).map((val, i) => (
                                <td
                                  key={i}
                                  className="px-6 py-4 text-sm text-gray-900 border-r border-gray-200 last:border-r-0"
                                >
                                  {String(val)}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </>
            )}

            <div className="mt-8 p-6 bg-gradient-to-br from-gray-50 to-slate-50 rounded-2xl border-2 border-gray-200">
              <h3 className="font-bold text-gray-800 mb-3 text-lg">
                How to Use:
              </h3>
              <ol className="text-sm text-gray-700 space-y-2 list-decimal list-inside">
                <li className="pl-2">
                  Click Settings to enter Google Apps Script URL (one-time
                  setup)
                </li>
                <li className="pl-2">
                  Upload new Simple History log downloaded from WordPress
                </li>
                <li className="pl-2">
                  (Optional) Upload existing spreadsheet to remove duplicates
                </li>
                <li className="pl-2">
                  Click "Start Comparison & Filtering" button
                </li>
                <li className="pl-2">
                  Use "Add to Google Sheets" for auto-upload or download Excel
                  file
                </li>
              </ol>
              <div className="mt-4 pt-4 border-t border-gray-300">
                <p className="text-xs text-gray-600">
                  <span className="font-semibold">Filter criteria:</span> Column
                  H = "MHeiniger" or "IHeiniger" / Column K contains "Updated
                  product"
                </p>
                <p className="text-xs text-gray-600 mt-1">
                  <span className="font-semibold">Duplicate check:</span>{" "}
                  Timestamp (Column A) + Action (Column K) combination
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
