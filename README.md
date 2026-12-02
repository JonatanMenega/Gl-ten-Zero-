# Glúten Zero

Aplicativo web responsivo para descobrir ofertas de produtos sem glúten, pesquisar itens e acompanhar preços.

## Estado atual

Esta é a primeira estrutura visual (MVP inicial), feita com React, TypeScript e Vite. Os produtos e preços exibidos são **dados demonstrativos**, não ofertas reais.

### Funcionalidades da primeira entrega
- Layout responsivo para celular e computador.
- Busca por produto, marca ou mercado.
- Filtro por categoria.
- Salvar e remover ofertas dos favoritos (estado local da sessão).
- Aviso para conferir rótulos e informações do fabricante.

## Tecnologias
- React 18
- TypeScript
- Vite
- Lucide React

## Executar localmente

Requer Node.js 20 ou superior.

```bash
npm install
npm run dev
```

Para validar a versão de produção:

```bash
npm run build
npm run preview
```

## Próximas etapas
1. Definir identidade visual e validar o fluxo com usuários.
2. Criar catálogo e banco de dados.
3. Integrar autenticação e persistência de favoritos.
4. Definir fontes confiáveis para produtos, composição e preços.
5. Implementar localização e cadastro de estabelecimentos/ofertas.

## Segurança da informação sobre glúten

O app não deve declarar que um alimento é seguro apenas pelo nome ou categoria. A classificação precisa de informação verificável da embalagem/fabricante e deve exibir a fonte e a data de atualização. Alertas e textos educativos não substituem a leitura do rótulo nem orientação profissional.
