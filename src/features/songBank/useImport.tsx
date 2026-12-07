import { useRef, useState, type ReactNode } from 'react';
import { useAppDispatch, useAppSelector } from '../../app/store';
import { ImportPreviewDialog } from '../../components/ImportPreviewDialog';
import { mergeImport, type ImportChoices } from '../../domain/importMerge';
import { readExportifyFiles, type ReadResult } from '../../io/exportify';
import { catalogImported } from '../../store/catalogSlice';
import { selectCatalog } from '../../store/selectors';

/** The file picker and preview dialog behind "Import Library". */
export function useImport() {
  const dispatch = useAppDispatch();
  const catalog = useAppSelector(selectCatalog);
  const input = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<ReadResult | null>(null);

  const readFiles = async (files: File[]) => {
    if (files.length > 0) setUpload(await readExportifyFiles(files));
  };

  const confirm = (choices: ImportChoices) => {
    if (!upload) return;
    dispatch(catalogImported(mergeImport(catalog, upload.sources, choices, new Date().toISOString())));
    setUpload(null);
  };

  const elements: ReactNode = (
    <>
      <input
        ref={input}
        type="file"
        accept=".zip,.csv"
        multiple
        hidden
        data-testid="import-input"
        onChange={(event) => {
          void readFiles([...(event.target.files ?? [])]);
          event.target.value = ''; // so the same file can be picked again
        }}
      />
      {upload && upload.sources.length > 0 && (
        <ImportPreviewDialog
          catalog={catalog}
          parsed={upload.sources}
          errors={upload.errors}
          onCancel={() => setUpload(null)}
          onConfirm={confirm}
        />
      )}
    </>
  );

  return {
    chooseFiles: () => input.current?.click(),
    readFiles,
    /** Problems from an upload that had nothing to import. */
    errors: upload && upload.sources.length === 0 ? upload.errors : [],
    elements,
  };
}
