import { Component, lazy, Suspense, type ReactNode } from 'react';
import type { ThemeMode } from '../../hooks/useTheme';
import { ScopeConstellation } from './ScopeConstellation';

const LazySpline = lazy(() => import('@splinetool/react-spline'));

interface SplineErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface SplineErrorBoundaryState {
  hasError: boolean;
}

class SplineErrorBoundary extends Component<
  SplineErrorBoundaryProps,
  SplineErrorBoundaryState
> {
  state: SplineErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): SplineErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface SplineSceneProps {
  sceneUrl?: string;
  className?: string;
  theme?: ThemeMode;
}

/**
 * Renders a Spline `.splinecode` scene when `sceneUrl` is provided,
 * falling back seamlessly to our custom Three.js ScopeConstellation.
 */
export function SplineScene({ sceneUrl, className = '', theme = 'dark' }: SplineSceneProps) {
  const configuredUrl = sceneUrl ?? (import.meta.env.VITE_SPLINE_SCENE_URL as string | undefined);

  if (!configuredUrl) {
    return <ScopeConstellation className={className} theme={theme} />;
  }

  return (
    <SplineErrorBoundary fallback={<ScopeConstellation className={className} theme={theme} />}>
      <Suspense fallback={<ScopeConstellation className={className} theme={theme} />}>
        <div className={`h-full w-full ${className}`}>
          <LazySpline scene={configuredUrl} />
        </div>
      </Suspense>
    </SplineErrorBoundary>
  );
}
