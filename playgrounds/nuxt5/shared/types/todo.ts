export interface Todo {
  id: number
  todo: string
  completed: boolean
  userId: number
}

export interface TodosResponse {
  todos: Todo[]
  total: number
  skip: number
  limit: number
}

export interface User {
  id: number
  firstName: string
  lastName: string
  age: number
  email: string
  phone: string
  username: string
  role: string
  company: {
    name: string
    department: string
    title: string
  }
  address: {
    city: string
    state: string
    country: string
  }
}
