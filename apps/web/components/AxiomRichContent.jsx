'use client';
import {useEffect,useState} from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

function MermaidDiagram({code}){
 const [svg,setSvg]=useState(''),[error,setError]=useState('');
 useEffect(()=>{
  let alive=true;
  if(code.length>5000){setError('Diagram too large');return}
  (async()=>{
   try{
    const mermaid=(await import('mermaid')).default;
    mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'dark',maxTextSize:6000,
      flowchart:{htmlLabels:false},suppressErrorRendering:true});
    const id='axiom-mermaid-'+Math.random().toString(36).slice(2);
    const rendered=await mermaid.render(id,code);
    if(alive){setSvg('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(rendered.svg));setError('')}
   }catch{if(alive)setError('Could not render Mermaid diagram')}
  })();
  return()=>{alive=false};
 },[code]);
 return <div className="axiom-mermaid">{svg?<img src={svg} alt="AI-generated Mermaid diagram"/>:<pre>{error||'Rendering diagram…'}{error&&'\n'+code}</pre>}</div>;
}
export default function AxiomRichContent({text=''}) {
 return <div className="axiom-ai-rich">
   <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={{
     a:({href,children})=><a href={href} target="_blank" rel="noreferrer noopener">{children}</a>,
     img:()=>null,
     pre:({children})=>{
       const code=Array.isArray(children)?children[0]:children;
       if(code?.props?.className?.includes('language-mermaid'))
         return <MermaidDiagram code={String(code.props.children).trim()}/>;
       return <pre>{children}</pre>;
     },
     table:({children})=><div className="axiom-ai-table-wrap"><table>{children}</table></div>
   }}>{String(text)}</ReactMarkdown>
 </div>;
}
