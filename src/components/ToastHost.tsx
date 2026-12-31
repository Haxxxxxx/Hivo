import { useToast } from "../store/useToast";
import { Toast } from "../ui";

/** The one toast on screen, bottom centre: what just changed and the way
 * back. The store owns the 6 seconds. */
export function ToastHost() {
  const toast = useToast((s) => s.toast);
  const dismiss = useToast((s) => s.dismiss);
  if (!toast) return null;
  const undo = toast.undo;
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-50 flex justify-center px-6 [&>*]:pointer-events-auto">
      <Toast
        key={toast.id}
        onUndo={
          undo &&
          (() => {
            undo();
            dismiss();
          })
        }
      >
        {toast.text}
      </Toast>
    </div>
  );
}
