import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Ловит ошибки рендера, чтобы вместо белого экрана было понятное сообщение. */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#bfe7f5] p-6">
          <div className="panel w-full max-w-[380px] text-center">
            <h1 className="text-[24px] font-extrabold text-ink">Что-то пошло не так</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">
              Игра столкнулась с ошибкой. Попробуй перезапустить — рекорды сохранены.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-3d btn-primary mt-5 h-12 w-full rounded-full text-[16px] font-extrabold"
            >
              Перезапустить
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
