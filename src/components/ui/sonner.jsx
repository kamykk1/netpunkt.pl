import { Toaster as Sonner } from 'sonner';

/** Powiadomienia sonner (toast.success / toast.error w panelu admina). */
const Toaster = (props) => (
  <Sonner
    position="top-center"
    richColors
    closeButton
    duration={8000}
    {...props}
  />
);

export { Toaster };