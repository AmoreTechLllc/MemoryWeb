import { useLocation, useNavigate } from "react-router-dom";
import Icon from "../../components/ui/Icon";

export default function ComposePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const close = () =>
    location.key !== "default" ? navigate(-1) : navigate("/");

  return (
    <section className="px-5 pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="flex items-center justify-between">
        <button
          onClick={close}
          aria-label="Close"
          className="grid h-[34px] w-[34px] place-items-center rounded-full bg-chip transition-opacity active:opacity-70"
        >
          <Icon name="close" size={18} />
        </button>
        <span className="font-mono text-[11px] uppercase tracking-[0.05em] text-ink2">
          New post
        </span>
        <span className="w-[34px]" />
      </div>
      <p className="mt-6 text-ink2">The composer goes here.</p>
    </section>
  );
}
