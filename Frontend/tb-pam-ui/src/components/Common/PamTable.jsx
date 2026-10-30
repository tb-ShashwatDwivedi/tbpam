import { Table as SharedTable } from '@tb/cybersio-shared-original';
import { getTableErrorDisplay } from '../../utils/tableErrorDisplay';
import TableFetchError from './TableFetchError';

const defaultErrorRenderer = (error) => <TableFetchError error={error} />;

/**
 * PAM wrapper around platform Table — friendly, compact fetch errors.
 */
export default function PamTable(props) {
  const {
    errorRenderer,
    renderError,
    errorComponent,
    formatErrorMessage,
    ...rest
  } = props;

  const customRenderer = errorRenderer ?? renderError ?? errorComponent ?? defaultErrorRenderer;

  const formatError =
    formatErrorMessage ??
    ((err) => {
      const { title, detail } = getTableErrorDisplay(err);
      return detail ? `${title} — ${detail}` : title;
    });

  return (
    <SharedTable
      {...rest}
      errorRenderer={customRenderer}
      renderError={customRenderer}
      errorComponent={customRenderer}
      formatErrorMessage={formatError}
    />
  );
}
