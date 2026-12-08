import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { 
  Upload, 
  X, 
  CheckCircle, 
  AlertCircle, 
  FileSpreadsheet, 
  Download, 
  RefreshCw,
  FileCheck,
  HelpCircle
} from 'lucide-react';
import { API } from '../config/api';

const BulkImport = ({ token, onImportComplete, showToast }) => {
  const [file, setFile] = useState(null);
  const [data, setData] = useState([]);
  const [preview, setPreview] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failedRecords, setFailedRecords] = useState([]);
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);

  const processFile = (selectedFile) => {
    if (!selectedFile) return;
    if (selectedFile.size > 5 * 1024 * 1024) {
      if (showToast) {
        showToast({ type: 'error', title: 'File Too Large', message: 'Maximum spreadsheet size is 5MB.' });
      } else {
        alert('Maximum spreadsheet size is 5MB.');
      }
      return;
    }
    setFile(selectedFile);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const bstr = evt.target.result;
        const wb = XLSX.read(bstr, { type: 'binary' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        const rawData = XLSX.utils.sheet_to_json(ws);

        if (!rawData || rawData.length === 0) {
          if (showToast) {
            showToast({ type: 'warning', title: 'Empty Sheet', message: 'The uploaded file has no data rows.' });
          } else {
            alert('The file contains no data.');
          }
          return;
        }

        if (rawData.length > 100) {
          if (showToast) {
            showToast({ type: 'error', title: 'Too Many Rows', message: 'Maximum 100 rows per import.' });
          } else {
            alert('Maximum 100 rows per import.');
          }
          return;
        }

        // Validate and whitelist expected columns only
        const validatedData = rawData.map((row, index) => {
          const errors = [];
          if (!row.title) errors.push('Missing title');
          if (!row.price || isNaN(row.price) || Number(row.price) <= 0) errors.push('Invalid price');
          if (!row.propertyType) errors.push('Missing propertyType');
          if (!row.bedrooms || isNaN(row.bedrooms)) errors.push('Missing bedrooms');
          if (!row.bathrooms || isNaN(row.bathrooms)) errors.push('Missing bathrooms');
          if (!row.areaSqft || isNaN(row.areaSqft)) errors.push('Missing areaSqft');
          if (!row.lng || !row.lat || isNaN(row.lng) || isNaN(row.lat)) errors.push('Missing coordinates (lng/lat)');
          if (row.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email)) errors.push('Invalid email format');
          if (row.phone && !/^[0-9\-\+\s\(\)]{10,15}$/.test(row.phone)) errors.push('Invalid phone format');

          return {
            title: row.title,
            description: row.description,
            status: row.status,
            propertyType: row.propertyType,
            price: row.price,
            bedrooms: row.bedrooms,
            bathrooms: row.bathrooms,
            areaSqft: row.areaSqft,
            street: row.street,
            city: row.city,
            state: row.state,
            zip: row.zip,
            country: row.country,
            lng: row.lng,
            lat: row.lat,
            imageUrls: row.imageUrls,
            email: row.email,
            phone: row.phone,
            _rowNum: index + 2, // header is row 1
            _errors: errors,
          };
        });

        setData(validatedData);
        setPreview(true);
        if (showToast) {
          showToast({ 
            type: 'info', 
            title: 'File Loaded', 
            message: `Parsed ${validatedData.length} records from ${selectedFile.name}` 
          });
        }
      } catch (err) {
        if (showToast) {
          showToast({ type: 'error', title: 'File Error', message: 'Failed to read spreadsheet: ' + err.message });
        }
      }
    };
    reader.readAsBinaryString(selectedFile);
  };

  const handleFileUpload = (e) => {
    const selectedFile = e.target.files[0];
    processFile(selectedFile);
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleImport = async () => {
    const validData = data.filter((row) => row._errors.length === 0);
    if (validData.length === 0) {
      if (showToast) {
        showToast({ type: 'warning', title: 'No Valid Records', message: 'Please fix validation errors before importing.' });
      } else {
        alert('No valid records to import.');
      }
      return;
    }

    setImporting(true);
    setProgress(0);
    const chunkSize = 10;
    let newFailedRecords = [
      ...data
        .filter((row) => row._errors.length > 0)
        .map((row) => ({
          ...row,
          error: row._errors.join(', '),
        })),
    ];

    let successCount = 0;

    for (let i = 0; i < validData.length; i += chunkSize) {
      const chunk = validData.slice(i, i + chunkSize);
      try {
        const response = await fetch(API.admin.bulkImport, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ properties: chunk }),
        });
        const result = await response.json();

        if (result.success && result.results) {
          if (result.results.success) {
            successCount += result.results.success.length;
          }
          if (result.results.failed && result.results.failed.length > 0) {
            const failedChunk = result.results.failed.map((f) => {
              const origRow = chunk.find((c) => c._rowNum === f.rowNum) || {};
              return { ...origRow, error: f.error };
            });
            newFailedRecords = [...newFailedRecords, ...failedChunk];
          }
        } else {
          newFailedRecords = [
            ...newFailedRecords,
            ...chunk.map((c) => ({ ...c, error: result.message || 'Server Error' })),
          ];
        }
      } catch (error) {
        newFailedRecords = [
          ...newFailedRecords,
          ...chunk.map((c) => ({ ...c, error: error.message })),
        ];
      }

      setProgress(Math.min(validData.length, i + chunkSize));
    }

    setFailedRecords(newFailedRecords);
    setImporting(false);

    if (newFailedRecords.length === 0) {
      if (showToast) {
        showToast({
          type: 'success',
          title: 'Import Complete',
          message: `Successfully imported all ${successCount} properties!`,
        });
      } else {
        alert('All properties imported successfully!');
      }
      setPreview(false);
      setFile(null);
      setData([]);
      if (onImportComplete) onImportComplete();
    } else {
      if (showToast) {
        showToast({
          type: 'warning',
          title: 'Import Finished with Warnings',
          message: `${successCount} imported, ${newFailedRecords.length} failed. Check error log.`,
        });
      }
    }
  };

  const downloadFailedRecords = () => {
    if (failedRecords.length === 0) return;
    const cleanRecords = failedRecords.map(({ _rowNum, _errors, ...rest }) => ({
      Row: _rowNum,
      ...rest,
    }));
    const ws = XLSX.utils.json_to_sheet(cleanRecords);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Failed Records');
    XLSX.writeFile(wb, 'failed_property_imports.xlsx');
  };

  const downloadSampleTemplate = () => {
    const templateData = [
      {
        title: 'Luxury 4BHK Villa with Private Pool',
        price: 35000000,
        propertyType: 'villa',
        bedrooms: 4,
        bathrooms: 4,
        areaSqft: 3800,
        street: '12 Banjara Hills Road',
        city: 'Hyderabad',
        state: 'Telangana',
        zip: '500034',
        country: 'India',
        lng: 78.4312,
        lat: 17.4156,
        description: 'Spectacular contemporary villa with landscaped garden, private plunge pool, and smart home systems.',
        imageUrls: 'https://images.unsplash.com/photo-1600585154340-be6161a56a0c,https://images.unsplash.com/photo-1600596542815-ffad4c1539a9',
        phone: '9876543210',
        email: 'agent@luxuryestates.com',
      },
      {
        title: 'Modern High-Rise 3BHK Apartment',
        price: 18500000,
        propertyType: 'apartment',
        bedrooms: 3,
        bathrooms: 3,
        areaSqft: 2100,
        street: '45 Hitec City Boulevard',
        city: 'Hyderabad',
        state: 'Telangana',
        zip: '500081',
        country: 'India',
        lng: 78.3752,
        lat: 17.4474,
        description: 'Prime tech-corridor view, covered balcony, Italian marble flooring, and clubhouse amenities.',
        imageUrls: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00',
        phone: '9123456789',
        email: 'owner@primeprops.com',
      },
    ];

    const ws = XLSX.utils.json_to_sheet(templateData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Properties_Template');
    XLSX.writeFile(wb, 'property_bulk_import_template.xlsx');

    if (showToast) {
      showToast({
        type: 'success',
        title: 'Template Downloaded',
        message: 'property_bulk_import_template.xlsx is ready for editing.',
      });
    }
  };

  const resetForm = () => {
    setFile(null);
    setData([]);
    setPreview(false);
    setFailedRecords([]);
    setProgress(0);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validCount = data.filter((r) => r._errors.length === 0).length;
  const invalidCount = data.length - validCount;

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1629] p-6 sm:p-8 text-slate-900 dark:text-slate-100 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2 font-geist">
            <FileSpreadsheet className="w-5 h-5 text-blue-600 dark:text-blue-400 stroke-[1.8]" />
            Bulk Import Properties
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-geist">
            Upload Excel (.xlsx, .xls) or CSV files to quickly ingest multiple listings at once.
          </p>
        </div>

        <button
          onClick={downloadSampleTemplate}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 transition-colors shrink-0 font-geist cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          Download Sample Template (.xlsx)
        </button>
      </div>

      {!preview ? (
        <div>
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-10 sm:p-14 flex flex-col items-center justify-center transition-all cursor-pointer ${
              dragActive
                ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/20'
                : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/70'
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-900 flex items-center justify-center mb-3 text-blue-600 dark:text-blue-400">
              <Upload className="w-5 h-5 stroke-[1.8]" />
            </div>
            <p className="text-slate-900 dark:text-white font-medium text-sm mb-1 font-geist">
              Click to select or drag and drop spreadsheet
            </p>
            <p className="text-slate-500 dark:text-slate-400 text-xs mb-4 font-geist">
              Supports .xlsx, .xls, and .csv with automatic column validation
            </p>
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".xlsx, .xls, .csv"
              className="hidden"
            />
            <span className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors font-geist">
              Browse Files
            </span>
          </div>

          <div className="mt-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/60">
            <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5 font-geist">
              <HelpCircle className="w-4 h-4 text-slate-400" /> Expected File Columns
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-slate-600 dark:text-slate-400 font-mono">
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">title *</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">price *</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">propertyType *</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">bedrooms *</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">bathrooms *</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">areaSqft *</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium">lng & lat *</span>
              <span>street, city, state</span>
              <span>description</span>
              <span>imageUrls (comma-separated)</span>
              <span>phone, email</span>
              <span>status (for_sale / for_rent)</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Banner */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 p-4 rounded-xl gap-3">
            <div>
              <p className="font-semibold text-slate-900 dark:text-white text-xs font-geist flex items-center gap-2">
                <FileCheck className="w-4 h-4 text-emerald-500" /> File: {file?.name}
              </p>
              <div className="flex items-center gap-4 mt-1.5 text-xs font-geist">
                <span className="text-slate-500 dark:text-slate-400">Total: {data.length}</span>
                <span className="text-emerald-600 dark:text-emerald-400 font-medium">Valid: {validCount}</span>
                {invalidCount > 0 && (
                  <span className="text-rose-500 dark:text-rose-400 font-medium">Invalid: {invalidCount}</span>
                )}
              </div>
            </div>

            {!importing && failedRecords.length === 0 && (
              <button
                onClick={resetForm}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700"
                title="Cancel and choose another file"
              >
                <X className="w-4 h-4 stroke-[2]" />
              </button>
            )}
          </div>

          {/* Progress Indicator */}
          {importing && (
            <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
              <div className="flex justify-between text-xs mb-2 text-blue-700 dark:text-blue-300 font-geist">
                <span>Ingesting listings into database & Cloudinary...</span>
                <span>
                  {progress} / {validCount} ({Math.round((progress / validCount) * 100 || 0)}%)
                </span>
              </div>
              <div className="w-full bg-slate-200 dark:bg-slate-800 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${(progress / validCount) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Failed Records Banner */}
          {failedRecords.length > 0 && !importing && (
            <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/60 p-4 rounded-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-rose-900 dark:text-rose-200 font-semibold text-xs flex items-center font-geist">
                  <AlertCircle className="w-4 h-4 text-rose-500 mr-2 shrink-0" />
                  {failedRecords.length} records encountered issues
                </h3>
                <p className="text-rose-700 dark:text-rose-300/80 text-[11px] mt-0.5 font-geist">
                  Download the failed rows spreadsheet to review errors, make edits, and re-upload.
                </p>
              </div>
              <div className="flex gap-2 shrink-0">
                <button
                  onClick={downloadFailedRecords}
                  className="px-3 py-1.5 bg-rose-600 text-white hover:bg-rose-700 rounded-lg transition flex items-center text-xs font-medium font-geist"
                >
                  <Download className="w-3.5 h-3.5 mr-1.5" /> Download Errors
                </button>
                <button
                  onClick={resetForm}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg transition flex items-center text-xs font-medium font-geist"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" /> Start Over
                </button>
              </div>
            </div>
          )}

          {/* Records Preview Table */}
          {failedRecords.length === 0 && (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-xl max-h-96">
              <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300 font-geist">
                <thead className="bg-slate-100 dark:bg-slate-800/90 text-slate-600 dark:text-slate-400 sticky top-0 uppercase tracking-wider text-[10px] backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="p-3">Row</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Title</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Type</th>
                    <th className="p-3">Beds / Baths</th>
                    <th className="p-3">City</th>
                    <th className="p-3">Coordinates</th>
                    <th className="p-3">Issues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900/60">
                  {data.slice(0, 100).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="p-3 text-slate-400 font-mono">{row._rowNum}</td>
                      <td className="p-3">
                        {row._errors.length === 0 ? (
                          <CheckCircle className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-rose-500" />
                        )}
                      </td>
                      <td className="p-3 font-medium text-slate-900 dark:text-white max-w-[200px] truncate">
                        {row.title || '—'}
                      </td>
                      <td className="p-3 text-slate-700 dark:text-slate-200 font-mono">
                        {row.price ? `₹${Number(row.price).toLocaleString('en-IN')}` : '—'}
                      </td>
                      <td className="p-3 capitalize text-slate-500 dark:text-slate-400">{row.propertyType || '—'}</td>
                      <td className="p-3 text-slate-500 dark:text-slate-400">
                        {row.bedrooms || 0}B / {row.bathrooms || 0}Ba
                      </td>
                      <td className="p-3 text-slate-600 dark:text-slate-300">{row.city || '—'}</td>
                      <td className="p-3 text-slate-400 font-mono text-[11px]">
                        {row.lat && row.lng ? `${Number(row.lat).toFixed(2)}, ${Number(row.lng).toFixed(2)}` : 'Missing'}
                      </td>
                      <td className="p-3 text-[11px]">
                        {row._errors.length > 0 ? (
                          <span className="text-rose-500 font-medium">{row._errors.join(', ')}</span>
                        ) : (
                          <span className="text-emerald-500 font-medium">Valid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.length > 100 && (
                <div className="p-3 text-center text-slate-400 text-xs bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800">
                  Showing first 100 rows out of {data.length}
                </div>
              )}
            </div>
          )}

          {/* Action Footer */}
          {!importing && failedRecords.length === 0 && (
            <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                onClick={resetForm}
                className="px-4 py-2 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-medium transition-colors font-geist cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleImport}
                disabled={validCount === 0}
                className={`px-5 py-2 rounded-lg text-xs font-semibold transition-all shadow-xs font-geist ${
                  validCount > 0
                    ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed border border-slate-200 dark:border-slate-700'
                }`}
              >
                Confirm Import ({validCount} Valid)
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default BulkImport;
