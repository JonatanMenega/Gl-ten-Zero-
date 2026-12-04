import { useEffect, useState } from "react";
import {
  ArrowLeft, ArrowRight, Bookmark, Camera, CheckCircle2, CircleHelp,
  MapPin, MessageSquareText, Search, ShieldCheck, SkipForward, Store,
  Utensils, X
} from "lucide-react";
import "./tutorial.css";

type Props = { userId: string; onClose: () => void };
const steps = [
  { eyebrow:"BOAS-VINDAS", title:"Conheça o Glúten Zero", text:"Um espaço para descobrir produtos, ofertas, estabelecimentos e experiências relacionadas à alimentação sem glúten. Este guia rápido mostra onde encontrar cada recurso.", icon:CheckCircle2, bullets:["Explore no seu ritmo","Avance e volte quando quiser","Pule o tutorial a qualquer momento"], action:"Vamos começar" },
  { eyebrow:"PASSO 1 · SUA REGIÃO", title:"Encontre opções perto de você", text:"A localização ajuda a priorizar mercados, lojas e restaurantes da sua cidade e bairro. A busca pode usar a região aproximada e os dados públicos dos estabelecimentos.", icon:MapPin, bullets:["Veja estabelecimentos próximos","Consulte endereço e informações disponíveis","Use a opção de mapa/rota quando disponível"], action:"Próximo" },
  { eyebrow:"PASSO 2 · PRODUTOS", title:"Pesquise produtos e ofertas", text:"Na área Produtos e ofertas, procure por nome, marca ou mercado. Explore categorias, filtre empresas e ordene os resultados para comparar o que está disponível.", icon:Search, bullets:["Pesquise por produto, marca ou mercado","Filtre por categoria e estabelecimento","Confira preço, quantidade, loja e validade da oferta quando informados"], action:"Próximo" },
  { eyebrow:"PASSO 3 · INFORMAÇÃO", title:"Confira a situação do glúten", text:"Observe sempre a indicação e a fonte da informação. Nem todo produto listado tem ausência de glúten confirmada; confira também o rótulo atualizado e os alertas de traços.", icon:ShieldCheck, bullets:["Diferencie informação confirmada de dados pendentes","Consulte ingredientes, alergênicos e fonte quando disponíveis","Confirme o rótulo na embalagem antes de consumir"], action:"Próximo" },
  { eyebrow:"PASSO 4 · FAVORITOS", title:"Guarde o que deseja acompanhar", text:"Use o botão de salvar nos produtos para montar sua lista de favoritos. A área Salvos permite voltar rapidamente aos itens que interessam.", icon:Bookmark, bullets:["Salve produtos para consultar depois","Acesse pelo botão Salvos no topo","Remova dos salvos quando não precisar mais"], action:"Próximo" },
  { eyebrow:"PASSO 5 · ONDE ENCONTRAR", title:"Descubra mercados e restaurantes", text:"No diretório Onde encontrar, explore estabelecimentos e veja os dados públicos cadastrados, como endereço, contato, horário e informações sobre opções sem glúten.", icon:Store, bullets:["Pesquise mercados, lojas, padarias e restaurantes","Confira endereço e formas de contato disponíveis","Abra o mapa/rota quando essa informação estiver disponível"], action:"Próximo" },
  { eyebrow:"PASSO 6 · RECEITAS", title:"Inspire-se com receitas", text:"A área Receitas reúne ideias de preparações sem glúten, com ingredientes, tempo estimado e modo de preparo. Confira os ingredientes de cada produto utilizado.", icon:Utensils, bullets:["Explore receitas por ocasião","Veja ingredientes e etapas do preparo","Verifique os rótulos dos ingredientes industrializados"], action:"Próximo" },
  { eyebrow:"PASSO 7 · COMUNIDADE", title:"Ajude a ampliar o catálogo", text:"Em Contribuições, você pode procurar um produto pelo código de barras ou informar os dados de um item que ainda não encontrou. É possível enviar informações e fotos para análise.", icon:Camera, bullets:["Use a leitura de código de barras quando disponível","Cadastre nome, marca, embalagem e informações do rótulo","Envie dados de loja e preço quando souber; contribuições podem passar por revisão"], action:"Próximo" },
  { eyebrow:"PASSO 8 · EXPERIÊNCIAS", title:"Compartilhe e consulte avaliações", text:"Conte como foi sua visita a um estabelecimento, publique fotos e consulte avaliações de produtos e locais. As publicações passam por moderação antes de ficarem públicas.", icon:MessageSquareText, bullets:["Compartilhe relatos e fotos em Experiências","Avalie produtos e estabelecimentos","Considere os relatos como experiências individuais, não como garantia de segurança alimentar"], action:"Próximo" },
  { eyebrow:"TUDO PRONTO", title:"Agora é com você!", text:"Você já conhece as principais áreas do Glúten Zero. Explore o aplicativo e volte a este guia sempre que quiser.", icon:CheckCircle2, bullets:["Use o menu para navegar entre as áreas","Toque em Ajuda / Tutorial para rever este passo a passo","Confira sempre as fontes e os rótulos"], action:"Começar a explorar" }
];

export default function Tutorial({userId,onClose}:Props) {
  const [step,setStep]=useState(0);
  const current=steps[step];
  const Icon=current.icon;
  useEffect(()=>{setStep(0);},[userId]);
  function finish(){try{localStorage.setItem("gz:tutorial-completed:"+userId,"1");}catch{} onClose();}
  return <div className="gz-tutorial-backdrop" role="presentation">
    <section className="gz-tutorial" role="dialog" aria-modal="true" aria-labelledby="gz-tutorial-title">
      <header className="gz-tutorial-header">
        <div className="gz-tutorial-brand"><span>GZ</span><strong>Glúten Zero <small>GUIA DE BOAS-VINDAS</small></strong></div>
        <button type="button" className="gz-tutorial-close" onClick={finish} aria-label="Pular tutorial"><SkipForward size={17}/> <span>Pular tutorial</span></button>
      </header>
      <div className="gz-tutorial-progress" aria-label={`Etapa ${step+1} de ${steps.length}`}>
        {steps.map((item,index)=><span key={item.eyebrow} className={index<=step?"done":""}/>)}
      </div>
      <div className="gz-tutorial-content">
        <div className="gz-tutorial-illustration"><Icon size={42} strokeWidth={1.8}/></div>
        <span className="gz-tutorial-eyebrow">{current.eyebrow}</span>
        <h2 id="gz-tutorial-title">{current.title}</h2>
        <p>{current.text}</p>
        <ul>{current.bullets.map(item=><li key={item}><CheckCircle2 size={17}/>{item}</li>)}</ul>
      </div>
      <footer className="gz-tutorial-footer">
        <span className="gz-tutorial-count">Etapa {step+1} de {steps.length}</span>
        <div className="gz-tutorial-actions">
          {step>0&&<button type="button" className="gz-tutorial-back" onClick={()=>setStep(value=>value-1)}><ArrowLeft size={17}/> Voltar</button>}
          <button type="button" className="gz-tutorial-next" onClick={()=>step===steps.length-1?finish():setStep(value=>value+1)}>{current.action}{step===steps.length-1?<CheckCircle2 size={17}/>:<ArrowRight size={17}/>}</button>
        </div>
      </footer>
    </section>
  </div>;
}
