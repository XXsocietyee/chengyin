import request from '@/utils/request'

export function listPromoCode(query) {
  return request({
    url: '/business/promoCode/list',
    method: 'get',
    params: query
  })
}

export function generatePromoCode(data) {
  return request({
    url: '/business/promoCode/generate',
    method: 'post',
    data: data
  })
}

export function voidPromoCode(id) {
  return request({
    url: '/business/promoCode/' + id + '/void',
    method: 'put'
  })
}
