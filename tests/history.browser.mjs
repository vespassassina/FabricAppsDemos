export async function verifyHistory() {
  const $ = s => document.querySelector(s);
  const search = text => {
    $('#search').value = text;
    $('#search').dispatchEvent(new Event('input', { bubbles: true }));
  };
  const back = () => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Back timed out')), 2000);
    window.addEventListener('popstate', () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
    history.back();
  });

  search('fleet');
  $('[aria-label="Industry: Mobility"]').click();
  $('#guide-08').click();
  if (location.hash !== '#/cars/guide') throw new Error('Not at guide');
  $('#home-link').click();
  $('#clear').click();
  search('hospital');
  await back();
  if (location.hash !== '#/cars/guide') throw new Error('First back not at guide');
  await back();
  if (location.hash && location.hash !== '#/') throw new Error(`Wrong URL: ${location.hash}`);
  if ($('#search').value !== 'fleet') throw new Error('Search not fleet');
  if ($('#count').textContent !== '1 result') throw new Error('Count not 1');
  if (!$('#applied [aria-label="Remove Industry: Mobility"]')) throw new Error('Mobility not applied');
  if (document.activeElement !== $('#guide-08')) throw new Error('Focus not guide-08');
  return { success: true };
}
