import { AppError } from './errors.js';

export const STATES = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
export const digits = (value) => String(value ?? '').replace(/\D/g, '');
const text = (value) => typeof value === 'string' ? value.trim() : '';
const fail = (fields) => { if (Object.keys(fields).length) throw new AppError(400, 'Confira os campos destacados.', fields); };

export function isCPF(value) {
  const cpf = digits(value);
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1+$/.test(cpf)) return false;
  return [9, 10].every((size) => {
    const sum = [...cpf.slice(0, size)].reduce((total, n, i) => total + Number(n) * (size + 1 - i), 0);
    const remainder = (sum * 10) % 11;
    return (remainder === 10 ? 0 : remainder) === Number(cpf[size]);
  });
}

// Aceita o formato numerico tradicional e o formato alfanumerico de 12 bases + 2 DVs.
export function normalizeCNPJ(value) { return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
export function isCNPJ(value) {
  const cnpj = normalizeCNPJ(value);
  if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(\d)\1+$/.test(cnpj)) return false;
  return [12, 13].every((size) => {
    const weights = size === 12 ? [5,4,3,2,9,8,7,6,5,4,3,2] : [6,5,4,3,2,9,8,7,6,5,4,3,2];
    const sum = [...cnpj.slice(0, size)].reduce((total, c, i) => total + (c.charCodeAt(0) - 48) * weights[i], 0);
    const remainder = sum % 11;
    return (remainder < 2 ? 0 : 11 - remainder) === Number(cnpj[size]);
  });
}

export function validateAddress(input) {
  const result = Object.fromEntries(['cep','logradouro','bairro','cidade','uf','regiao'].map((key) => [key, text(input?.[key])]));
  result.cep = digits(result.cep);
  result.uf = result.uf.toUpperCase();
  const fields = {};
  if (result.cep.length !== 8) fields.cep = 'Informe um CEP com 8 dígitos.';
  for (const key of ['logradouro','bairro','cidade']) if (!result[key] || result[key].length > 160) fields[key] = 'Preencha este campo (até 160 caracteres).';
  if (!STATES.includes(result.uf)) fields.uf = 'Selecione uma UF válida.';
  if (result.regiao.length > 40) fields.regiao = 'Use até 40 caracteres.';
  fail(fields);
  return result;
}

export function validatePhone(input) {
  const result = { ddd: digits(input?.ddd), numero: digits(input?.numero) };
  const fields = {};
  if (!/^[1-9]\d$/.test(result.ddd)) fields.ddd = 'Informe um DDD com 2 dígitos.';
  if (!/^\d{8,9}$/.test(result.numero)) fields.numero = 'Informe um número com 8 ou 9 dígitos.';
  fail(fields);
  return result;
}

export function validatePerson(kind, input) {
  const fields = {};
  const result = { nome: text(input?.nome), email: text(input?.email).toLowerCase() };
  if (result.nome.length < 2 || result.nome.length > 120) fields.nome = 'Informe um nome de 2 a 120 caracteres.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.email) || result.email.length > 160) fields.email = 'Informe um e-mail válido.';
  if (kind === 'pf') {
    result.cpf = digits(input?.cpf);
    if (!isCPF(result.cpf)) fields.cpf = 'Informe um CPF válido.';
    result.titulo = Object.fromEntries(['numero','zona','secao'].map((key) => [key, text(input?.titulo?.[key])]));
    if (!/^\d{1,12}$/.test(result.titulo.numero)) fields['titulo.numero'] = 'Informe o número do título (até 12 dígitos).';
    for (const key of ['zona','secao']) if (!/^\d{1,4}$/.test(result.titulo[key])) fields[`titulo.${key}`] = 'Informe até 4 dígitos.';
  } else {
    result.cnpj = normalizeCNPJ(input?.cnpj);
    if (!isCNPJ(result.cnpj)) fields.cnpj = 'Informe um CNPJ válido.';
    result.ie = { numero: text(input?.ie?.numero), estado: text(input?.ie?.estado).toUpperCase(), dataRegistro: text(input?.ie?.dataRegistro) };
    if (!result.ie.numero || result.ie.numero.length > 30) fields['ie.numero'] = 'Informe a inscrição estadual (até 30 caracteres).';
    if (!STATES.includes(result.ie.estado)) fields['ie.estado'] = 'Selecione uma UF válida.';
    const date = result.ie.dataRegistro;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0,10) !== date) fields['ie.dataRegistro'] = 'Informe uma data válida.';
  }
  fail(fields);
  return result;
}
