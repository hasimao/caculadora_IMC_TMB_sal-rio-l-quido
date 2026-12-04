// ---------- Utilidades ----------
const $ = id => document.getElementById(id);
const brl = v => v.toLocaleString('pt-BR', {style:'currency', currency:'BRL'});
const n1 = v => v.toLocaleString('pt-BR', {minimumFractionDigits:1, maximumFractionDigits:1});
const n0 = v => Math.round(v).toLocaleString('pt-BR');

function showError(prefix, msg){
  const e = $(prefix+'-err'); e.textContent = msg; e.classList.add('show');
  $(prefix+'-res').classList.remove('show');
}
function clearError(prefix){ $(prefix+'-err').classList.remove('show'); }

// ---------- Abas ----------
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach(t => t.setAttribute('aria-selected', 'false'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.setAttribute('aria-selected', 'true');
    $(tab.dataset.target).classList.add('active');
  });
});

// ---------- Limpar ----------
document.querySelectorAll('[data-clear]').forEach(btn => {
  btn.addEventListener('click', () => {
    const p = btn.dataset.clear;
    $(p).querySelectorAll('input').forEach(i => i.value = (i.id === 'sal-dep' || i.id === 'sal-outros') ? '0' : '');
    clearError(p);
    $(p+'-res').classList.remove('show');
  });
});

// ---------- IMC ----------
const faixasIMC = [
  {max:18.5, nome:'Abaixo do peso', cls:'warn', txt:'< 18,5'},
  {max:25,   nome:'Peso normal', cls:'ok', txt:'18,5 a 24,9'},
  {max:30,   nome:'Sobrepeso', cls:'warn', txt:'25,0 a 29,9'},
  {max:35,   nome:'Obesidade grau I', cls:'bad', txt:'30,0 a 34,9'},
  {max:40,   nome:'Obesidade grau II', cls:'bad', txt:'35,0 a 39,9'},
  {max:Infinity, nome:'Obesidade grau III', cls:'bad', txt:'≥ 40,0'}
];

$('imc-calc').addEventListener('click', () => {
  const peso = parseFloat($('imc-peso').value);
  const alturaM = parseFloat($('imc-altura').value) / 100;
  if (!(peso > 0) || !(alturaM > 0.3)) return showError('imc', 'Informe peso (kg) e altura (cm) válidos.');
  clearError('imc');

  const imc = peso / (alturaM * alturaM);
  const faixa = faixasIMC.find(f => imc < f.max);

  $('imc-val').textContent = n1(imc);
  const cls = $('imc-cls'); cls.textContent = faixa.nome; cls.className = 'tag ' + faixa.cls;
  $('imc-ideal').textContent = 'Faixa de peso normal para sua altura: ' +
    n1(18.5 * alturaM * alturaM) + ' kg a ' + n1(24.9 * alturaM * alturaM) + ' kg.';

  $('imc-table').innerHTML = faixasIMC.map(f =>
    `<tr class="${f === faixa ? 'hl' : ''}"><td>${f.nome}</td><td class="num">${f.txt}</td></tr>`).join('');
  $('imc-res').classList.add('show');
});

// ---------- TMB (Mifflin-St Jeor) ----------
$('tmb-calc').addEventListener('click', () => {
  const sexo = $('tmb-sexo').value;
  const idade = parseFloat($('tmb-idade').value);
  const peso = parseFloat($('tmb-peso').value);
  const altura = parseFloat($('tmb-altura').value);
  const fator = parseFloat($('tmb-ativ').value);
  if (!(idade > 0) || !(peso > 0) || !(altura > 0)) return showError('tmb', 'Preencha idade, peso e altura com valores válidos.');
  clearError('tmb');

  const base = 10 * peso + 6.25 * altura - 5 * idade;
  const tmb = sexo === 'm' ? base + 5 : base - 161;
  const total = tmb * fator;

  $('tmb-val').textContent = n0(tmb) + ' kcal';
  $('tmb-total').textContent = n0(total) + ' kcal';
  $('tmb-perder').textContent = n0(total * 0.85) + ' kcal';
  $('tmb-ganhar').textContent = n0(total * 1.15) + ' kcal';
  $('tmb-res').classList.add('show');
});

// ---------- Salário líquido (tabelas 2026) ----------
const INSS_FAIXAS = [
  {ate:1621.00, aliq:0.075},
  {ate:2902.84, aliq:0.09},
  {ate:4354.27, aliq:0.12},
  {ate:8475.55, aliq:0.14}   // teto de contribuição
];
const IRRF_FAIXAS = [
  {ate:2428.80, aliq:0,     ded:0},
  {ate:2826.65, aliq:0.075, ded:182.16},
  {ate:3751.05, aliq:0.15,  ded:394.16},
  {ate:4664.68, aliq:0.225, ded:675.49},
  {ate:Infinity, aliq:0.275, ded:908.73}
];
const DEDUCAO_DEPENDENTE = 189.59;
const DESCONTO_SIMPLIFICADO = 607.20;

function calcINSS(bruto){
  let total = 0, anterior = 0;
  for (const f of INSS_FAIXAS){
    if (bruto > anterior){
      total += (Math.min(bruto, f.ate) - anterior) * f.aliq;
    }
    anterior = f.ate;
  }
  return total;
}

function calcIRRF(bruto, inss, dependentes){
  // Escolhe a dedução mais vantajosa: legal (INSS + dependentes) ou simplificada
  const legal = inss + dependentes * DEDUCAO_DEPENDENTE;
  const deducao = Math.max(legal, DESCONTO_SIMPLIFICADO);
  const base = Math.max(0, bruto - deducao);
  const f = IRRF_FAIXAS.find(x => base <= x.ate);
  let imposto = Math.max(0, base * f.aliq - f.ded);

  // Redutor da Lei 15.270/2025 (calculado sobre o rendimento bruto)
  let redutor = 0;
  if (bruto <= 5000) redutor = 312.89;
  else if (bruto <= 7350) redutor = 978.62 - 0.133145 * bruto;
  redutor = Math.min(Math.max(redutor, 0), imposto);

  return {base, imposto, redutor, final: imposto - redutor};
}

$('sal-calc').addEventListener('click', () => {
  const bruto = parseFloat($('sal-bruto').value);
  const dep = parseInt($('sal-dep').value) || 0;
  const outros = parseFloat($('sal-outros').value) || 0;
  if (!(bruto > 0)) return showError('sal', 'Informe um salário bruto válido.');
  if (dep < 0 || outros < 0) return showError('sal', 'Dependentes e descontos não podem ser negativos.');
  clearError('sal');

  const inss = calcINSS(bruto);
  const ir = calcIRRF(bruto, inss, dep);
  const liquido = bruto - inss - ir.final - outros;

  $('sal-liq').textContent = brl(liquido);
  const linhas = [
    ['Salário bruto', brl(bruto), ''],
    ['(−) INSS', brl(inss), 'bad'],
    ['(−) Imposto de Renda (IRRF)', brl(ir.final), 'bad'],
    ['(−) Outros descontos', brl(outros), 'bad'],
    ['Salário líquido', brl(liquido), 'ok']
  ];
  $('sal-table').innerHTML = linhas.map((l, i) =>
    `<tr class="${i === 0 || i === 4 ? 'hl' : ''}"><td>${l[0]}</td><td class="num ${l[2]}">${l[1]}</td></tr>`).join('') +
    `<tr><td colspan="2" class="note" style="white-space:normal">Base do IRRF: ${brl(ir.base)} · Imposto pela tabela: ${brl(ir.imposto)} · Redutor 2026: ${brl(ir.redutor)}</td></tr>`;
  $('sal-res').classList.add('show');
});

// Enter calcula
document.querySelectorAll('.panel input').forEach(inp => {
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter') inp.closest('.panel').querySelector('.btn:not(.sec)').click();
  });
});
