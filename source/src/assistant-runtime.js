InteractAI.Class((function Assistant(_props){
  Inherit(this,Component);
  const _this=this;
  let _project="";
  const stopWords=['the','and','for','looking','show','what','are','you','some','projects','can','please'];
  async function sendMessage(message){
    await _this.wait((_=>!AppState.get('InteractAIAssistant/isThinking')));
    AppState.set('InteractAIAssistant/isThinking',!0);
    const raw=String(message||'').toLowerCase();
    const query=`${_project?`I'm looking at ${_project}. `:''}${raw}`;
    const terms=query.match(/[a-z0-9]+/g)?.filter(term=>term.length>2&&!stopWords.includes(term))||[];
    const ranked=(window.CMS_DATA?.projects||[]).map(project=>{
      const fields=`${project.title} ${project.subhead} ${project.body} ${project.tags}`.toLowerCase();
      const chinese=(project.keywords||[]).reduce((score,keyword)=>score+(raw.includes(String(keyword).toLowerCase())?6:0),0);
      const english=terms.reduce((score,term)=>score+(fields.includes(term)?(new RegExp(`\\b${term}\\b`).test(project.title.toLowerCase())?5:1):0),0);
      return {project,score:chinese+english};
    }).sort((a,b)=>b.score-a.score||a.project.priority-b.project.priority);
    const best=ranked[0]?.score>0?ranked[0]:null;
    const text=best?.project.body||'翻一翻这十四格档案。';
    AppState.set('InteractAIAssistant/isThinking',!1);
    if(best) AppState.set('CMSData/slug',{slug:best.project.perma,message:text},!0);
    return text;
  }
  AppState.bind('Work/project',(data=>{_project=data?data.perma:'';}));
  this.once=sendMessage;
  Dev.expose('sendMessage',sendMessage);
})),InteractAI.Class((function GPT
