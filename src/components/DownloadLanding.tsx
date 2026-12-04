import { useEffect, useState } from "react";
import { ArrowLeft, Download, Smartphone, Share2, MonitorDown } from "lucide-react";

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome:"accepted"|"dismissed"; platform:string }> };

export default function DownloadLanding() {
  const [prompt,setPrompt]=useState<InstallPrompt|null>(null);
  const [message,setMessage]=useState("");

  useEffect(()=>{
    const handler=(event:Event)=>{event.preventDefault();setPrompt(event as InstallPrompt);};
    window.addEventListener("beforeinstallprompt",handler);
    return ()=>window.removeEventListener("beforeinstallprompt",handler);
  },[]);

  async function install() {
    if(!prompt) {
      setMessage("Se o botão de instalação não aparecer, use as orientações abaixo para adicionar o Glúten Zero à tela inicial.");
      return;
    }
    await prompt.prompt();
    const choice=await prompt.userChoice;
    setPrompt(null);
    setMessage(choice.outcome==="accepted"?"Pedido de instalação aceito. Aguarde o aplicativo aparecer na tela inicial.":"A instalação não foi concluída. Você pode tentar novamente pelo menu do navegador.");
  }

  async function share() {
    const url=window.location.href;
    try {
      if(navigator.share) await navigator.share({title:"Glúten Zero",text:"Instale o Glúten Zero e encontre produtos e informações sobre alimentos sem glúten.",url});
      else {await navigator.clipboard.writeText(url);setMessage("Link copiado. Agora é só compartilhar em qualquer rede social.");}
    } catch(error) { if(error instanceof Error && error.name!=="AbortError") setMessage("Não foi possível abrir o compartilhamento."); }
  }

  return <main className="download-landing">
    <header className="download-header"><a href="/" className="download-back"><ArrowLeft size={17}/> Voltar ao Glúten Zero</a><img src="/brand-logo.svg" alt="Glúten Zero"/></header>
    <section className="download-card">
      <span className="section-kicker">LEVE O GLÚTEN ZERO COM VOCÊ</span>
      <h1>Instale o aplicativo no seu celular.</h1>
      <p className="download-lead">O Glúten Zero funciona como um aplicativo instalado pela internet (PWA). Não precisa procurar APK em sites externos.</p>
      <button className="download-main-button" type="button" onClick={()=>void install()}><Download size={19}/> {prompt?"Instalar agora":"Como instalar o app"}</button>
      {message&&<p className="download-message" role="status">{message}</p>}
      <div className="download-instructions">
        <article><div className="download-icon"><Smartphone/></div><div><h2>Android — Chrome</h2><ol><li>Abra esta página no Google Chrome.</li><li>Toque no menu de três pontos (⋮), no canto superior.</li><li>Escolha “Instalar app” ou “Adicionar à tela inicial”.</li><li>Confirme. O ícone do Glúten Zero ficará na tela inicial.</li></ol></div></article>
        <article><div className="download-icon"><Smartphone/></div><div><h2>iPhone — Safari</h2><ol><li>Abra esta página no Safari.</li><li>Toque no botão Compartilhar do navegador.</li><li>Escolha “Adicionar à Tela de Início”.</li><li>Toque em “Adicionar”.</li></ol></div></article>
        <article><div className="download-icon"><MonitorDown/></div><div><h2>Computador</h2><ol><li>Abra o Glúten Zero no Chrome ou Edge.</li><li>Use o ícone de instalação na barra de endereço ou o menu do navegador.</li><li>Confirme para abrir o app em uma janela própria.</li></ol></div></article>
      </div>
      <button className="download-share-button" type="button" onClick={()=>void share()}><Share2 size={17}/> Compartilhar esta página</button>
      <p className="download-note">A opção de instalação depende do navegador e do dispositivo. O Glúten Zero é um PWA; esta página não baixa um arquivo APK.</p>
    </section>
    <footer className="download-footer">Glúten Zero · Informação clara. Escolhas conscientes.</footer>
  </main>;
}
