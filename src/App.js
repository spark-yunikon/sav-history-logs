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
  Info,
} from "lucide-react";

export default function ProductChangeTracker() {
  const [newLogFile, setNewLogFile] = useState(null);
  const [existingLogFile, setExistingLogFile] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [status, setStatus] = useState("");
  const [filteredData, setFilteredData] = useState([]);
  const [error, setError] = useState("");
  const [stats, setStats] = useState({ total: 0, filtered: 0, new: 0 });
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
    setStats({ total: 0, filtered: 0, new: 0 });
  };

  const handleExistingLogUpload = async (e) => {
    const uploadedFile = e.target.files[0];
    if (!uploadedFile) return;
    setExistingLogFile(uploadedFile);
    setError("");
    setStatus("");
    setFilteredData([]);
    setStats({ total: 0, filtered: 0, new: 0 });
  };

  const processWorkflow = async () => {
    if (!newLogFile) {
      setError("Please upload the latest 3-month log file.");
      return;
    }
    setProcessing(true);
    setStatus("Reading log file(s)...");
    setError("");

    try {
      const newHtmlText = await newLogFile.text();
      setStatus("Extracting product changes from latest log...");

      const newEntries = extractProductUpdates(newHtmlText);

      setStatus(
        `Found ${newEntries.length} product updates. Filtering for title/image/description changes...`
      );

      const filteredChanges = [];
      newEntries.forEach((entry) => {
        // Convert date format: "14. November 2025" → "2025-11-14"
        const convertDate = (dateStr) => {
          const months = {
            January: "01",
            February: "02",
            March: "03",
            April: "04",
            May: "05",
            June: "06",
            July: "07",
            August: "08",
            September: "09",
            October: "10",
            November: "11",
            December: "12",
          };
          const parts = dateStr.split(" ");
          const day = parts[0].replace(".", "").padStart(2, "0");
          const month = months[parts[1]];
          const year = parts[2];
          return `${year}-${month}-${day}`;
        };

        const dateOnly = convertDate(entry.date.split(" - ")[0]);

        if (entry.titleChange) {
          filteredChanges.push({
            Date: dateOnly,
            "Product Name": entry.productName,
            "Change Type": "Title",
            Before: entry.titleChange.before || "",
            After: entry.titleChange.after || "",
            "Edit URL": entry.editUrl || "",
            "Reviewed?": "",
            _key: `${entry.productName}|Title|${entry.date}`,
          });
        }

        if (entry.imageChange) {
          filteredChanges.push({
            Date: dateOnly,
            "Product Name": entry.productName,
            "Change Type": "Image",
            Before: entry.imageChange.before || "",
            After: entry.imageChange.after || "",
            "Edit URL": entry.editUrl || "",
            "Reviewed?": "",
            _key: `${entry.productName}|Image|${entry.date}`,
          });
        }

        if (entry.descriptionChange) {
          filteredChanges.push({
            Date: dateOnly,
            "Product Name": entry.productName,
            "Change Type": "Description",
            Before: entry.descriptionChange.before || "",
            After: entry.descriptionChange.after || "",
            "Edit URL": entry.editUrl || "",
            "Reviewed?": "",
            _key: `${entry.productName}|Description|${entry.date}`,
          });
        }
      });

      let finalChanges = filteredChanges;
      let duplicateCount = 0;

      if (existingLogFile) {
        setStatus("Comparing with previous log to remove duplicates...");
        const oldHtmlText = await existingLogFile.text();
        const oldEntries = extractProductUpdates(oldHtmlText);

        const existingKeys = new Set();
        oldEntries.forEach((entry) => {
          if (entry.titleChange) {
            existingKeys.add(`${entry.productName}|Title|${entry.date}`);
          }
          if (entry.imageChange) {
            existingKeys.add(`${entry.productName}|Image|${entry.date}`);
          }
          if (entry.descriptionChange) {
            existingKeys.add(`${entry.productName}|Description|${entry.date}`);
          }
        });

        finalChanges = filteredChanges.filter((change) => {
          const isDuplicate = existingKeys.has(change._key);
          if (isDuplicate) duplicateCount++;
          return !isDuplicate;
        });

        setStats({
          total: newEntries.length,
          filtered: filteredChanges.length,
          new: finalChanges.length,
        });

        setStatus(
          `Found ${finalChanges.length} new changes (${duplicateCount} duplicates removed)`
        );
      } else {
        setStats({
          total: newEntries.length,
          filtered: filteredChanges.length,
          new: filteredChanges.length,
        });
        setStatus(
          `Found ${finalChanges.length} product changes ready to sync!`
        );
      }

      const displayChanges = finalChanges.map((change) => {
        const { _key, ...rest } = change;
        return rest;
      });

      setFilteredData(displayChanges);

      if (displayChanges.length === 0 && filteredChanges.length === 0) {
        setError(
          "No title, image, or description changes found in the log file."
        );
      } else if (displayChanges.length === 0 && filteredChanges.length > 0) {
        setError(
          "All changes already exist in the previous log. No new changes to add."
        );
      }
    } catch (err) {
      setError(`Error: ${err.message}`);
      console.error(err);
    } finally {
      setProcessing(false);
    }
  };

  const extractProductUpdates = (htmlText) => {
    const entries = [];
    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlText, "text/html");
    const logItems = doc.querySelectorAll("li");

    logItems.forEach((li) => {
      // Extract user name
      // const userNameElement = li.querySelector(
      //   ".SimpleHistoryLogitem__headerUserProfileLink strong"
      // );
      // if (!userNameElement) return;

      // const userName = userNameElement.textContent.trim();
      // if (
      //   userName !== "Marcel Heiniger" &&
      //   userName !== "Isabelle Heiniger" &&
      //   userName !== "Robert Schlag"
      // )
      //   return;

      // Extract user email
      const emailElement = li.querySelector(
        ".SimpleHistoryLogitem__headerUserProfileLink .SimpleHistoryLogitem__headerEmail"
      );
      if (!emailElement) return;
      const userEmail = emailElement.textContent.trim();

      // Filter by email instead of name
      const allowedEmails = [
        "shop@savinis.ch",
        "marcel.heiniger@savinis.ch",
        "isabelle.heiniger@savinis.ch",
      ];

      if (!allowedEmails.includes(userEmail)) return;

      // Check if it's a product update
      const updateText = li.textContent;
      if (!updateText.includes("Updated product")) return;

      // Extract product name
      const productLinkRegex = /Updated product\s+.*?"([^"]+)"/;
      const productMatch = updateText.match(productLinkRegex);
      if (!productMatch) return;

      const productName = productMatch[1];

      // Extract date
      const dateElement = li.querySelector(".SimpleHistoryLogitem__when span");
      const dateMatch = dateElement ? dateElement.getAttribute("title") : null;
      const date = dateMatch ? dateMatch.split(" local time")[0].trim() : "";

      // Extract edit URL
      const editLink = li.querySelector('a[href*="post.php"]');
      const editUrl = editLink
        ? editLink.getAttribute("href")
        : `Edit: ${productName}`;

      // Extract content from the log item
      const content = li.innerHTML;

      const entry = {
        productName,
        date,
        userEmail,
        editUrl,
        titleChange: extractTitleChange(content),
        imageChange: extractImageChange(content),
        descriptionChange: extractDescriptionChange(content),
      };

      entries.push(entry);
    });

    return entries;
  };

  const extractTitleChange = (content) => {
    // Look for Title row in the table
    if (!content.includes("<td>Title</td>")) return null;

    // Extract deleted and added text from diff table
    const deletedMatch = content.match(
      /<span class="screen-reader-text">Deleted:\s*<\/span>([^<]*)<del>([^<]*)<\/del>/
    );
    const addedMatch = content.match(
      /<span class="screen-reader-text">Added:\s*<\/span>([^<]*)<ins>([^<]*)<\/ins>/
    );

    if (deletedMatch || addedMatch) {
      let before = "";
      let after = "";

      if (deletedMatch) {
        before = (deletedMatch[1] + deletedMatch[2]).trim();
      }

      if (addedMatch) {
        after = (addedMatch[1] + addedMatch[2]).trim();
      }

      if (before || after) {
        return { before, after };
      }
    }

    return null;
  };

  const extractImageChange = (content) => {
    // Look for thumb_id, thumb_title, or Featured image in the table
    const hasThumbId = content.includes("<td>thumb_id</td>");
    const hasThumbTitle = content.includes("<td>thumb_title</td>");
    const hasFeaturedImage = content.includes("Featured image");

    if (!hasThumbId && !hasThumbTitle && !hasFeaturedImage) return null;

    let before = "";
    let after = "";

    // Try to extract thumb_title change
    if (hasThumbTitle) {
      const thumbTitleSection = content.match(
        /<td>thumb_title<\/td><td>[\s\S]*?<\/td>/
      );
      if (thumbTitleSection) {
        const deletedMatch = thumbTitleSection[0].match(
          /Deleted:\s*<\/span>([^<]+)/
        );
        const addedMatch = thumbTitleSection[0].match(
          /Added:\s*<\/span>([^<]+)/
        );

        if (deletedMatch) before = deletedMatch[1].trim();
        if (addedMatch) after = addedMatch[1].trim();
      }
    }

    // Try to extract thumb_id change
    if (!before && !after && hasThumbId) {
      const thumbIdSection = content.match(
        /<td>thumb_id<\/td><td>[\s\S]*?<\/td>/
      );
      if (thumbIdSection) {
        const deletedMatch = thumbIdSection[0].match(
          /Deleted:\s*<\/span>(\d+)/
        );
        const addedMatch = thumbIdSection[0].match(/Added:\s*<\/span>(\d+)/);

        if (deletedMatch) before = `Image ID: ${deletedMatch[1]}`;
        if (addedMatch) after = `Image ID: ${addedMatch[1]}`;
      }
    }

    // Check for Featured image mention
    if (!before && !after && hasFeaturedImage) {
      before = "Image changed";
      after = "See WordPress";
    }

    if (before || after) {
      return { before, after };
    }

    return null;
  };

  const extractDescriptionChange = (content) => {
    // Look for Content row in the table
    if (!content.includes("<td>Content</td>")) return null;

    const contentSection = content.match(/<td>Content<\/td><td>[\s\S]*?<\/td>/);
    if (!contentSection) return null;

    const deletedMatch = contentSection[0].match(
      /Deleted:\s*<\/span>([^<]*?)(?=<span class="screen-reader-text">Added:|$)/s
    );
    const addedMatch = contentSection[0].match(
      /Added:\s*<\/span>([^<]*?)(?=<\/td>|$)/s
    );

    if (deletedMatch || addedMatch) {
      const before = deletedMatch
        ? deletedMatch[1].replace(/<[^>]*>/g, "").trim()
        : "";
      const after = addedMatch
        ? addedMatch[1].replace(/<[^>]*>/g, "").trim()
        : "";

      if (before || after) {
        return { before, after };
      }
    }

    return null;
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
      // Sort by date descending (newest first)
      const sortedData = [...filteredData].sort((a, b) => {
        // Dates are now in YYYY-MM-DD format, easy to sort
        return a["Date"].localeCompare(b["Date"]); // Ascending order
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
        `✅ Successfully added ${filteredData.length} changes to Google Sheets!`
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
      const dateA = new Date(a["Date"] || 0);
      const dateB = new Date(b["Date"] || 0);
      return dateA - dateB;
    });

    let csvContent = "data:text/csv;charset=utf-8,";
    const headers = Object.keys(sortedData[0]);
    csvContent += headers.join(",") + "\n";

    sortedData.forEach((row) => {
      const values = headers.map((header) => {
        const value = row[header] || "";
        return `"${String(value).replace(/"/g, '""')}"`;
      });
      csvContent += values.join(",") + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    const timestamp = new Date().toISOString().split("T")[0];
    link.setAttribute("download", `product_changes_${timestamp}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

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
                  <h1 className="text-3xl font-bold">Product Change Tracker</h1>
                  <p className="text-blue-100 text-sm mt-1">
                    Filter & sync product changes from WordPress Simple History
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
            <div className="mb-8 p-6 bg-gradient-to-br from-blue-50 to-indigo-50 border-2 border-blue-200 rounded-2xl">
              <h3 className="font-bold text-gray-800 mb-3 flex items-center gap-2 text-lg">
                <Info className="w-5 h-5 text-blue-600" />
                Step 0: Export Logs from WordPress
              </h3>
              <div className="text-sm text-gray-700 space-y-2">
                <p className="font-semibold">Export Simple History Logs:</p>
                <ol className="list-decimal list-inside space-y-1 ml-4">
                  <li>Go to WordPress Dashboard → Simple History</li>
                  <li>Set date range to last 3 months</li>
                  <li>Click Export button and save as HTML</li>
                  <li>Upload the file below</li>
                </ol>
              </div>
            </div>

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
                <details className="mt-4">
                  <summary className="cursor-pointer text-sm font-semibold text-indigo-600 hover:text-indigo-800">
                    View Apps Script Code
                  </summary>
                  <pre className="mt-3 p-4 bg-gray-900 text-green-400 rounded-xl text-xs overflow-x-auto">{`function doPost(e) {
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const data = JSON.parse(e.postData.contents);
    
    // Add headers if sheet is empty
    if (sheet.getLastRow() === 0 && data.headers) {
      sheet.appendRow(data.headers);
      
      // Find the "Reviewed?" column and add data validation
      const headerRow = sheet.getRange(1, 1, 1, data.headers.length);
      const headers = headerRow.getValues()[0];
      const reviewedColIndex = headers.indexOf("Reviewed?") + 1;
      
      if (reviewedColIndex > 0) {
        // Format the Reviewed column header
        sheet.getRange(1, reviewedColIndex).setBackground('#f3f4f6');
      }
    }
    
    // Get current last row
    const startRow = sheet.getLastRow() + 1;
    
    // Add data rows
    if (data.rows && Array.isArray(data.rows)) {
      data.rows.forEach((row, index) => {
        sheet.appendRow(row);
      });
      
      // Add checkboxes to the Reviewed? column
      const headerRow = sheet.getRange(1, 1, 1, sheet.getLastColumn());
      const headers = headerRow.getValues()[0];
      const reviewedColIndex = headers.indexOf("Reviewed?") + 1;
      
      if (reviewedColIndex > 0) {
        const numRows = data.rows.length;
        const reviewedRange = sheet.getRange(startRow, reviewedColIndex, numRows, 1);
        reviewedRange.insertCheckboxes();
      }
    }
    
    return ContentService.createTextOutput(
      JSON.stringify({ 
        success: true, 
        count: data.rows ? data.rows.length : 0,
        message: 'Data added successfully'
      })
    ).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(
      JSON.stringify({ 
        success: false, 
        error: error.toString() 
      })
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
                  1. Latest Log (Required)
                </label>
                <label className="block cursor-pointer group">
                  <div className="border-2 border-dashed border-indigo-300 rounded-2xl p-8 hover:border-indigo-500 hover:bg-indigo-50 transition-all bg-gradient-to-br from-indigo-50 to-blue-50 group-hover:shadow-lg">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="bg-indigo-100 p-4 rounded-full group-hover:scale-110 transition-transform">
                        <FileText className="w-8 h-8 text-indigo-600" />
                      </div>
                      <span className="text-gray-700 font-medium text-center">
                        {newLogFile
                          ? newLogFile.name
                          : "Click to select latest log"}
                      </span>
                      <span className="text-xs text-gray-500">
                        3-month HTML log
                      </span>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".html,.htm"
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
                  2. Previous Log (Optional)
                </label>
                <label className="block cursor-pointer group">
                  <div className="border-2 border-dashed border-gray-300 rounded-2xl p-8 hover:border-green-500 hover:bg-green-50 transition-all bg-gradient-to-br from-gray-50 to-green-50 group-hover:shadow-lg">
                    <div className="flex flex-col items-center justify-center gap-3">
                      <div className="bg-gray-200 p-4 rounded-full group-hover:scale-110 transition-transform group-hover:bg-green-100">
                        <Database className="w-8 h-8 text-gray-500 group-hover:text-green-600" />
                      </div>
                      <span className="text-gray-600 font-medium text-center">
                        {existingLogFile
                          ? existingLogFile.name
                          : "For duplicate removal"}
                      </span>
                      <span className="text-xs text-gray-500">
                        Skip on first use
                      </span>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept=".html,.htm"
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
                3. Extract & Filter Changes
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
                    {existingLogFile ? "Compare & Filter" : "Extract Changes"}
                  </>
                )}
              </button>
            </div>

            {stats.total > 0 && (
              <div className="mb-8 p-6 bg-gradient-to-r from-blue-50 via-indigo-50 to-purple-50 border-2 border-indigo-200 rounded-2xl">
                <h3 className="font-bold text-indigo-900 mb-4 text-lg">
                  Processing Results
                </h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center bg-white bg-opacity-70 rounded-xl p-4">
                    <p className="text-3xl font-bold text-gray-800 mb-1">
                      {stats.total}
                    </p>
                    <p className="text-xs text-gray-600 font-medium">
                      Total Updates
                    </p>
                  </div>
                  <div className="text-center bg-white bg-opacity-70 rounded-xl p-4">
                    <p className="text-3xl font-bold text-blue-600 mb-1">
                      {stats.filtered}
                    </p>
                    <p className="text-xs text-gray-600 font-medium">
                      Filtered Changes
                    </p>
                  </div>
                  <div className="text-center bg-white bg-opacity-70 rounded-xl p-4">
                    <p className="text-3xl font-bold text-green-600 mb-1">
                      {stats.new}
                    </p>
                    <p className="text-xs text-gray-600 font-medium">
                      New to Sync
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
                    4. Sync to Google Sheets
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
                      Download CSV
                    </button>
                  </div>
                  <p className="text-xs text-gray-500 text-center font-medium bg-gray-50 py-2 rounded-xl">
                    {filteredData.length} new changes ready
                  </p>
                </div>

                <div className="mt-8">
                  <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <div className="bg-indigo-100 p-2 rounded-lg">
                      <FileText className="w-5 h-5 text-indigo-600" />
                    </div>
                    Changes Preview
                  </h3>
                  <div className="overflow-hidden border-2 border-gray-200 rounded-2xl shadow-lg">
                    <div className="overflow-x-auto max-h-96">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gradient-to-r from-gray-50 to-gray-100 sticky top-0">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase">
                              #
                            </th>
                            {Object.keys(filteredData[0]).map((key) => (
                              <th
                                key={key}
                                className="px-4 py-3 text-left text-xs font-bold text-gray-600 uppercase whitespace-nowrap"
                              >
                                {key}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {filteredData.map((row, idx) => (
                            <tr key={idx} className="hover:bg-blue-50">
                              <td className="px-4 py-3 text-sm text-gray-500 font-bold">
                                {idx + 1}
                              </td>
                              {Object.values(row).map((val, i) => (
                                <td
                                  key={i}
                                  className="px-4 py-3 text-sm text-gray-900"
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
                Workflow Summary:
              </h3>
              <ol className="text-sm text-gray-700 space-y-2 list-decimal list-inside">
                <li>Export 3-month log from WordPress Simple History</li>
                <li>
                  Upload latest log (required) and previous log (optional)
                </li>
                <li>
                  Click Extract/Compare to filter title, image, description
                  changes
                </li>
                <li>Sync filtered results to Google Sheets</li>
              </ol>
              <p className="text-xs text-gray-600 mt-3">
                <span className="font-semibold">Filters:</span> Only changes by
                MHeiniger/IHeiniger for Title, Image, or Description
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
