const $ = seletor => document.querySelector(seletor);
const quadra = $('#quadra');
const data = $('#data');
const reserva = $('#reserva');
const semana = $('#semana');
const fuso = 'America/Sao_Paulo';
const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: fuso }).format();
const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, hour: '2-digit', minute: '2-digit' });
const dias = Object.entries({ MONDAY: 'Segunda', TUESDAY: 'Terça', WEDNESDAY: 'Quarta', THURSDAY: 'Quinta', FRIDAY: 'Sexta', SATURDAY: 'Sábado', SUNDAY: 'Domingo' });
data.value = hoje;

for (const [dia, nome] of dias) {
  const grupo = document.createElement('fieldset');
  grupo.innerHTML = '<legend>' + nome + '</legend><label>Abertura<input type="time" step="1800" name="' + dia + '-a"></label><label>Fechamento<input type="time" step="1800" name="' + dia + '-f"></label>';
  $('#dias').append(grupo);
}

async function api(rota, method = 'GET', dados) {
  const opcoes = { method };
  if (dados !== undefined) {
    opcoes.headers = { 'Content-Type': 'application/json' };
    opcoes.body = JSON.stringify(dados);
  }
  const resposta = await fetch('/api' + rota, opcoes);
  const corpo = await resposta.json();
  if (!resposta.ok) throw new Error(corpo.campos?.map(campo => campo.mensagem).join(' ') || corpo.mensagem || 'Não foi possível concluir.');
  return corpo;
}

function avisar(texto, erro = false) {
  $('#aviso').textContent = texto;
  $('#aviso').classList.toggle('erro', erro);
}

const mostrarErro = erro => avisar(erro.message, true);
const caminho = () => '/quadras/' + quadra.value;

function preencher(select, itens, texto, id = select.value) {
  select.replaceChildren(new Option(texto, ''));
  itens.forEach(item => select.add(new Option(item.nome, item.id)));
  select.value = id;
  if (!select.value && itens.length) select.selectedIndex = 1;
}

let consulta = 0;
async function agenda() {
  const versao = ++consulta;
  const lista = $('#ocupados');
  const botao = reserva.querySelector('button');
  botao.disabled = true;
  lista.replaceChildren();
  $('#janela').textContent = 'Selecione uma quadra e uma data.';
  if (!quadra.value || !data.value) return;
  $('#janela').textContent = 'Carregando agenda...';
  try {
    const dia = await api(caminho() + '/agenda?data=' + data.value);
    if (versao !== consulta) return;
    const janela = dia.funcionamento;
    $('#janela').textContent = janela
      ? janela.abertura + ' às ' + janela.fechamento + (dia.reservas.length ? ' · Horários ocupados' : ' · Nenhuma reserva')
      : 'Quadra fechada nessa data.';
    botao.disabled = !janela || !dia.quadra.ativa || !reserva.elements.clienteId.value;
    for (const item of dia.reservas) {
      const li = document.createElement('li');
      li.textContent = hora.format(new Date(item.inicio)) + ' às ' + hora.format(new Date(item.fim));
      if (new Date(item.inicio) > new Date()) {
        const cancelar = document.createElement('button');
        cancelar.textContent = 'Cancelar';
        cancelar.onclick = async () => {
          if (!confirm('Cancelar esta reserva?')) return;
          cancelar.disabled = true;
          try {
            await api('/reservas/' + item.id + '/cancelamento', 'POST');
            avisar('Reserva cancelada.');
            await agenda();
          } catch (erro) { mostrarErro(erro); cancelar.disabled = false; }
        };
        li.append(cancelar);
      }
      lista.append(li);
    }
  } catch (erro) {
    if (versao !== consulta) return;
    $('#janela').textContent = 'Agenda indisponível.';
    throw erro;
  }
}

let leituraSemana = 0;
async function carregarSemana() {
  const versao = ++leituraSemana;
  const botao = semana.querySelector('button');
  botao.disabled = true;
  semana.reset();
  if (!quadra.value) return;
  const horarios = await api(caminho() + '/funcionamento');
  if (versao !== leituraSemana) return;
  for (const item of horarios) {
    semana.elements[item.diaSemana + '-a'].value = item.abertura;
    semana.elements[item.diaSemana + '-f'].value = item.fechamento;
  }
  botao.disabled = false;
}

function atualizarQuadra() { return Promise.all([agenda(), carregarSemana()]); }
quadra.onchange = () => atualizarQuadra().catch(mostrarErro);
data.onchange = reserva.elements.clienteId.onchange = () => agenda().catch(mostrarErro);

function enviar(form, acao) {
  form.addEventListener('submit', async evento => {
    evento.preventDefault();
    const botao = form.querySelector('button');
    botao.disabled = true;
    try {
      await acao(Object.fromEntries(new FormData(form)));
    } catch (erro) { mostrarErro(erro); }
    finally {
      if (form === reserva) await agenda().catch(mostrarErro);
      else if (form !== semana) botao.disabled = false;
    }
  });
}

enviar($('#cliente'), async dados => {
  const cliente = await api('/clientes', 'POST', dados);
  $('#cliente').reset();
  preencher(reserva.elements.clienteId, await api('/clientes'), 'Selecione um cliente', cliente.id);
  avisar('Cliente cadastrado.');
  await agenda();
});

enviar($('#cadastro'), async dados => {
  dados.precoHora = Number(dados.precoHora);
  const nova = await api('/quadras', 'POST', dados);
  $('#cadastro').reset();
  preencher(quadra, await api('/quadras'), 'Selecione uma quadra', nova.id);
  avisar('Quadra cadastrada. Configure o funcionamento semanal.');
  await atualizarQuadra();
});

enviar(semana, async dados => {
  const destino = caminho() + '/funcionamento';
  const versao = leituraSemana;
  try {
    const horarios = [];
    for (const [dia, nome] of dias) {
      const abertura = dados[dia + '-a'];
      const fechamento = dados[dia + '-f'];
      if (!abertura && !fechamento) continue;
      if (!abertura || !fechamento || abertura >= fechamento) throw new Error('Confira as horas de ' + nome.toLowerCase() + '.');
      horarios.push({ diaSemana: dia, abertura, fechamento });
    }
    await api(destino, 'PUT', horarios);
    avisar('Funcionamento salvo.');
    await agenda();
  } finally {
    if (versao === leituraSemana) semana.querySelector('button').disabled = false;
  }
});

enviar(reserva, async dados => {
  const offset = new Intl.DateTimeFormat('en-US', { timeZone: fuso, timeZoneName: 'longOffset' })
    .formatToParts(new Date(data.value + 'T12:00:00Z')).find(item => item.type === 'timeZoneName').value.replace('GMT', '');
  const criada = await api('/reservas', 'POST', {
    clienteId: Number(dados.clienteId), quadraId: Number(quadra.value),
    inicio: data.value + 'T' + dados.inicio + ':00' + offset,
    fim: data.value + 'T' + dados.fim + ':00' + offset
  });
  avisar('Reserva confirmada. Total: ' + Number(criada.valorTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) + '.');
});

Promise.all([api('/quadras'), api('/clientes')]).then(([quadras, clientes]) => {
  preencher(quadra, quadras, 'Selecione uma quadra');
  preencher(reserva.elements.clienteId, clientes, 'Selecione um cliente');
  return atualizarQuadra();
}).catch(mostrarErro);
