(() => {
  const config = window.PIXIEDOT_SUPABASE_CONFIG || {};
  const panel = document.getElementById('community-form-panel');
  if (!panel) return;
  const form = document.getElementById('community-form');
  const feedback = document.getElementById('community-feedback');
  const fileInput = document.getElementById('community-file');
  const canvas = document.getElementById('community-canvas');
  const pen = canvas.getContext('2d');
  let drawing = false, lastPoint = null;
  pen.fillStyle = '#ffffff'; pen.fillRect(0, 0, canvas.width, canvas.height);
  function pointFromEvent(event) { const r = canvas.getBoundingClientRect(); return {x:(event.clientX-r.left)*canvas.width/r.width,y:(event.clientY-r.top)*canvas.height/r.height}; }
  canvas.addEventListener('pointerdown', event => { drawing=true; lastPoint=pointFromEvent(event); canvas.setPointerCapture(event.pointerId); });
  canvas.addEventListener('pointermove', event => { if(!drawing)return; const point=pointFromEvent(event); pen.strokeStyle=document.getElementById('draw-color').value; pen.lineWidth=Number(document.getElementById('draw-size').value); pen.lineCap='round'; pen.lineJoin='round'; pen.beginPath(); pen.moveTo(lastPoint.x,lastPoint.y); pen.lineTo(point.x,point.y); pen.stroke(); lastPoint=point; });
  function stopDrawing(){drawing=false;lastPoint=null;}
  canvas.addEventListener('pointerup',stopDrawing); canvas.addEventListener('pointercancel',stopDrawing);
  document.getElementById('clear-drawing')?.addEventListener('click',()=>{pen.fillStyle='#ffffff';pen.fillRect(0,0,canvas.width,canvas.height);});
  const artFields = document.getElementById('art-fields');
  const musicFields = document.getElementById('music-fields');
  const musicLink = document.getElementById('community-link');
  let submissionType = 'art';
  let client = null;
  if (window.supabase?.createClient && config.url && config.publishableKey) {
    client = window.supabase.createClient(config.url, config.publishableKey);
  }
  function openForm(type) {
    submissionType = type;
    panel.hidden = false;
    artFields.hidden = type !== 'art';
    musicFields.hidden = type !== 'music';
    fileInput.required = false;
    if(type==='art'){pen.fillStyle='#ffffff';pen.fillRect(0,0,canvas.width,canvas.height);}
    musicLink.required = type === 'music';
    document.getElementById('community-form-title').textContent = type === 'art' ? 'SEND YOUR ART' : 'SHARE A TRACK';
    feedback.textContent = '';
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  document.getElementById('open-art-form')?.addEventListener('click', () => openForm('art'));
  document.getElementById('open-music-form')?.addEventListener('click', () => openForm('music'));
  document.getElementById('community-cancel')?.addEventListener('click', () => { panel.hidden = true; form.reset(); });
  async function loadApprovedGallery(){
    if(!client)return;
    const target=document.getElementById('community-gallery');
    const {data,error}=await client.from('community_submissions').select('id,nickname,description,kind,storage_path,music_url,created_at').eq('status','approved').order('created_at',{ascending:false}).limit(30);
    if(error){console.warn('Could not load approved community items:',error);return;}
    target.replaceChildren();
    for(const item of data||[]){
      const card=document.createElement('article');
      const heading=document.createElement('strong');heading.textContent=item.nickname;card.appendChild(heading);
      if(item.kind==='art'&&item.storage_path){const {data:link}=await client.storage.from('community-art').createSignedUrl(item.storage_path,3600);if(link?.signedUrl){const img=document.createElement('img');img.src=link.signedUrl;img.alt='Artwork shared by '+item.nickname;card.appendChild(img);}}
      if(item.kind==='music'&&item.music_url){const a=document.createElement('a');a.href=item.music_url;a.target='_blank';a.rel='noopener noreferrer';a.textContent='OPEN MUSIC LINK';card.appendChild(a);}
      if(item.description){const desc=document.createElement('p');desc.textContent=item.description;card.appendChild(desc);}
      target.appendChild(card);
    }
    if(!data?.length){const empty=document.createElement('p');empty.textContent='No approved creations yet — be the first to share something.';target.appendChild(empty);}
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!client) {
      feedback.textContent = 'SUPABASE NIJE POVEZAN — potrebno je unijeti Project URL i publishable key.';
      return;
    }
    const nickname = form.nickname.value.trim();
    const description = form.description.value.trim();
    const submit = document.getElementById('community-submit');
    if (!nickname) return;
    submit.disabled = true;
    feedback.textContent = 'SENDING…';
    try {
      // Anonymous auth gives each visitor a private upload namespace for Storage RLS.
      let { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        const signed = await client.auth.signInAnonymously();
        if (signed.error) throw signed.error;
      }
      let payload = { nickname, description, kind: submissionType, status: 'pending' };
      if (submissionType === 'art') {
        let file = fileInput.files?.[0];
        if(!file){ file = await new Promise(resolve=>canvas.toBlob(blob=>resolve(blob ? new File([blob], 'pixiedot-drawing.png', {type:'image/png'}) : null), 'image/png')); }
        const allowed = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
        if (!file || !allowed.includes(file.type) || file.size > 5 * 1024 * 1024) {
          throw new Error('Choose a PNG, JPG, WEBP or GIF image up to 5 MB.');
        }
        const user = (await client.auth.getUser()).data.user;
        if (!user) throw new Error('Could not verify the anonymous upload session.');
        const ext = ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'})[file.type];
        const path = `${user.id}/${crypto.randomUUID()}.${ext}`;
        const uploaded = await client.storage.from('community-art').upload(path, file, { contentType: file.type, upsert: false });
        if (uploaded.error) throw uploaded.error;
        payload.storage_path = path;
        payload.mime_type = file.type;
        payload.file_size = file.size;
      } else {
        const url = musicLink.value.trim();
        if (!/^https:\/\//i.test(url)) throw new Error('Please use a valid https:// music link.');
        payload.music_url = url;
      }
      const saved = await client.from('community_submissions').insert(payload);
      if (saved.error) throw saved.error;
      feedback.textContent = 'RECEIVED! Your submission is waiting for review. It will not appear publicly until approved.';
      form.reset(); pen.fillStyle='#ffffff';pen.fillRect(0,0,canvas.width,canvas.height);
    } catch (error) {
      console.error('PixieDot community submission:', error);
      feedback.textContent = error.message || 'Submission failed. Please try again later.';
    } finally {
      submit.disabled = false;
    }
  });
  loadApprovedGallery();
})();
