import { Compass, Shield, X } from 'lucide-react';

interface LoginModalProps {
  open: boolean;
  signingIn: boolean;
  errorMessage: string;
  onClose: () => void;
  onSelectProfile: (profile: 'turista' | 'admin') => Promise<void>;
}

export function LoginModal({
  open,
  signingIn,
  errorMessage,
  onClose,
  onSelectProfile,
}: LoginModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[70] bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/aistudio/Logo_Igle_Turismo_55173637.jfif"
              alt="Igle Turismo"
              className="h-8 w-auto rounded-md object-contain"
            />
            <h2 id="login-modal-title" className="text-lg font-semibold text-slate-900">
              Selecciona tu perfil de acceso
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="w-9 h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-600">
            Elige cómo deseas ingresar con tu cuenta de Google a <strong>Igle Turismo</strong>:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void onSelectProfile('turista')}
              className="text-left p-5 rounded-xl border border-slate-200 hover:border-cyan-700 hover:bg-cyan-50/40 transition-colors space-y-3 cursor-pointer disabled:opacity-60"
            >
              <div className="w-10 h-10 rounded-lg bg-cyan-800 text-white flex items-center justify-center">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Perfil Turista</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Explora rutas en El Salvador, paga tus reservaciones en línea y descarga tus
                  comprobantes.
                </p>
              </div>
              <span className="inline-block text-xs font-semibold text-cyan-800">
                {signingIn ? 'Conectando...' : 'Ingresar como Turista →'}
              </span>
            </button>

            <button
              type="button"
              disabled={signingIn}
              onClick={() => void onSelectProfile('admin')}
              className="text-left p-5 rounded-xl border border-slate-200 hover:border-slate-900 hover:bg-slate-50 transition-colors space-y-3 cursor-pointer disabled:opacity-60"
            >
              <div className="w-10 h-10 rounded-lg bg-slate-900 text-white flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-900">Administración</h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Acceso exclusivo para <span className="font-mono">igleturismo@gmail.com</span> y
                  correos autorizados.
                </p>
              </div>
              <span className="inline-block text-xs font-semibold text-slate-900">
                {signingIn ? 'Verificando...' : 'Ingresar a Administración →'}
              </span>
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs leading-relaxed"
            >
              {errorMessage}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
