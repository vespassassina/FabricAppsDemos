// D45: the one Fabric sign-in control shared by every protected view. Only a click starts sign-in (the
// SDK popup needs the gesture). The button is disabled while a sign-in runs, a failure shows a fixed
// message and allows retry, and success calls onSignedIn once. Callers decide what happens next; none
// may submit a question or start telemetry on the user's behalf.
export function signInButton(signIn, onSignedIn) {
  const wrap = document.createElement('span');
  const status = document.createElement('span');
  const button = document.createElement('button');
  wrap.className = 'fabric-signin';
  button.className = 'fabric-signin-btn';
  status.setAttribute('aria-live', 'polite');
  button.type = 'button';
  button.textContent = 'Sign in to Fabric';
  button.onclick = async () => {
    if (button.disabled) return;
    button.disabled = true;
    status.textContent = ' Signing in to Fabric…';
    try {
      await signIn();
    } catch {
      if (!button.isConnected) return;
      button.disabled = false;
      status.textContent = ' Fabric sign-in did not complete. Allow the sign-in window, then retry.';
      button.focus();
      return;
    }
    if (!button.isConnected) return;
    status.textContent = '';
    onSignedIn();
  };
  wrap.append(button, status);
  return wrap;
}

// D46: a different viewer after reauth. Both the client and the mounted view raise this; neither names an account.
export const wrongViewer = error => error?.stage === 'auth' && error.code === 'viewer';
export const viewerMismatch = () => Object.assign(
  new Error('The signed-in viewer is not the one who opened this view.'), { stage: 'auth', code: 'viewer' });
export const ORIGINAL_ACCOUNT = 'Use the original Fabric account to continue.';

// The one error that a click can fix: a direct visit with no restored named viewer.
export const needsSignIn = error => error?.stage === 'auth' && error.code === 'signin';
