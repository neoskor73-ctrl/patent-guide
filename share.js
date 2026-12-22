// 앱 주소 공유와 카카오톡 안 브라우저 안내.
// 카카오톡 공유는 휴대전화의 공유 창(navigator.share)으로 보낸다. 따로 카카오 개발자 열쇠가 필요 없다.
const SHARE = (() => {
  const HOME = 'https://neoskor73-ctrl.github.io/patent-guide/';
  const TITLE = '혼자 특허 길잡이';
  const TEXT = '변리사 없이 직접 특허를 출원하는 초보 발명가를 위한 무료 안내입니다.';

  const inKakao = () => typeof navigator !== 'undefined' && /KAKAOTALK/i.test(navigator.userAgent || '');
  // 인터넷 주소로 열었으면 그 주소(화면 위치 # 부분은 뺌)를, 내 컴퓨터 파일로 열었으면 공개 주소를 보낸다.
  function shareUrl(loc) {
    if (!loc || !/^https?:$/.test(loc.protocol)) return HOME;
    return loc.origin + loc.pathname.replace(/index\.html$/, '');
  }

  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    return new Promise((ok, fail) => {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy') ? ok() : fail(); } catch (e) { fail(e); }
      ta.remove();
    });
  }

  async function share() {
    const url = shareUrl(location);
    if (navigator.share) {
      try { await navigator.share({ title: TITLE, text: TEXT, url }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; } // 사용자가 닫음
    }
    try {
      await copy(url);
      alert(`앱 주소를 복사했습니다.\n${url}\n\n카카오톡 대화창에 붙여 넣어 보내세요.`);
    } catch (e) {
      prompt('아래 주소를 길게 눌러 복사한 뒤 카카오톡으로 보내세요.', url);
    }
  }

  // 카카오톡 안 브라우저는 파일 내려받기·저장이 잘 안 되므로 다른 브라우저로 열도록 안내한다.
  function kakaoBar() {
    if (!inKakao() || document.getElementById('kakaoBar')) return;
    const bar = document.createElement('div');
    bar.id = 'kakaoBar';
    bar.setAttribute('role', 'note');
    const p = document.createElement('span');
    p.textContent = '카카오톡 안에서는 파일 내려받기와 기록 저장이 잘 안 될 수 있습니다.';
    const go = document.createElement('a');
    go.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href);
    go.textContent = '다른 브라우저로 열기';
    const x = document.createElement('button');
    x.type = 'button'; x.textContent = '닫기';
    x.addEventListener('click', () => bar.remove());
    bar.append(p, go, x);
    document.body.prepend(bar);
  }

  function build() {
    ['shareBtn', 'shareBtn2'].forEach(id => {
      const b = document.getElementById(id);
      if (b) b.addEventListener('click', share);
    });
    kakaoBar();
  }

  if (typeof document !== 'undefined') build();
  return { shareUrl, inKakao, HOME };
})();

if (typeof module !== 'undefined') module.exports = SHARE;
