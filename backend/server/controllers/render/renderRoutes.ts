// @ts-ignore
import express from 'express'
import { renderMap } from './renderController'

const renderRoutes = express.Router()

renderRoutes.get('/map', renderMap)

export default renderRoutes