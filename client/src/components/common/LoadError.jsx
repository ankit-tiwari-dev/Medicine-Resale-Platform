import { AlertMessage } from "./AlertMessage";
import Button from "./Button";

/**
 * Shown when a page's data request fails, so a failure is not mistaken for
 * "no data". onRetry is called without arguments so a click event is never
 * passed through to the API helper as request params.
 */
const LoadError = ({ message, onRetry }) => (
  <div role="alert" className="space-y-3 py-6">
    <AlertMessage message={message || "Something went wrong while loading. Please try again."} />
    {onRetry && (
      <Button type="button" variant="outline" onClick={() => onRetry()}>
        Retry
      </Button>
    )}
  </div>
);

export default LoadError;
