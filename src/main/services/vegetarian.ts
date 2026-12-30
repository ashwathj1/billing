import { DB } from '../db'
import { product, User } from '../../shared/model'
import { saveProduct } from './catalog'

const prices = {
  "Breakfast": {
    "Idli (2)": 26,
    "Sambar Idli": 45,
    "Mini Idli (14)": 60,
    "Ghee Podi Idli": 65,
    "Rava Idli": 45,
    "Kanchipuram Idli": 55,
    "Medu Vadai": 16,
    "Sambar Vadai": 35,
    "Curd Vadai": 45,
    "Ven Pongal": 50,
    "Rava Khichdi": 50,
    "Upma": 45,
    "Poori Masala (2)": 65,
    "Appam with Coconut Milk": 70,
    "Idiyappam with Kurma": 65,
    "Kuzhi Paniyaram": 65,
    "Puttu with Kadala Curry": 80
  },
  "Dosa & uthappam": {
    "Plain Dosa": 55,
    "Masala Dosa": 75,
    "Ghee Roast": 90,
    "Ghee Masala Dosa": 100,
    "Podi Dosa": 80,
    "Onion Dosa": 75,
    "Mysore Masala Dosa": 95,
    "Rava Dosa": 80,
    "Onion Rava Dosa": 95,
    "Rava Masala Dosa": 95,
    "Paper Roast": 105,
    "Set Dosa": 75,
    "Paneer Dosa": 115,
    "Adai Avial": 95,
    "Kal Dosa": 65,
    "Pesarattu": 85,
    "Plain Uthappam": 60,
    "Onion Uthappam": 80,
    "Tomato Uthappam": 80,
    "Mixed Veg Uthappam": 90
  },
  "Meals": {
    "South Indian Meals": 130,
    "Special Meals": 180,
    "Mini Meals": 95,
    "North Indian Thali": 165,
    "Chapati Kurma (2)": 65,
    "Parotta Kurma (2)": 70,
    "Veg Kothu Parotta": 105,
    "Chilli Parotta": 110,
    "Chole Bhature": 110,
    "Extra Rice": 30,
    "Extra Chapati": 20,
    "Curd": 20,
    "Appalam": 10
  },
  "Rice & biryani": {
    "Sambar Rice": 65,
    "Curd Rice": 60,
    "Lemon Rice": 55,
    "Tomato Rice": 60,
    "Tamarind Rice": 60,
    "Coconut Rice": 60,
    "Bisibele Bath": 75,
    "Veg Biryani": 120,
    "Mushroom Biryani": 150,
    "Paneer Biryani": 160,
    "Veg Pulao": 125,
    "Jeera Rice": 105,
    "Ghee Rice": 110,
    "Steamed Rice": 55
  },
  "Soups & starters": {
    "Tomato Soup": 70,
    "Sweet Corn Soup": 85,
    "Hot and Sour Soup": 85,
    "Veg Clear Soup": 75,
    "Mushroom Soup": 90,
    "Paneer Tikka": 180,
    "Gobi 65": 115,
    "Paneer 65": 155,
    "Mushroom 65": 145,
    "Baby Corn 65": 145,
    "Chilli Paneer": 165,
    "Gobi Manchurian": 135,
    "Mushroom Manchurian": 155,
    "Chilli Baby Corn": 155,
    "Veg Spring Rolls": 110,
    "French Fries": 85
  },
  "Indian breads": {
    "Tandoori Roti": 30,
    "Butter Roti": 40,
    "Naan": 45,
    "Butter Naan": 55,
    "Garlic Naan": 65,
    "Kulcha": 55,
    "Aloo Paratha": 85,
    "Paneer Paratha": 100,
    "Phulka": 25,
    "Lachha Paratha": 65
  },
  "Main dishes": {
    "Paneer Butter Masala": 175,
    "Kadai Paneer": 175,
    "Palak Paneer": 165,
    "Matar Paneer": 165,
    "Paneer Tikka Masala": 185,
    "Veg Kurma": 110,
    "Veg Kadai": 150,
    "Mixed Vegetable Curry": 140,
    "Veg Kolhapuri": 155,
    "Malai Kofta": 175,
    "Dal Fry": 110,
    "Dal Tadka": 125,
    "Dal Makhani": 150,
    "Chana Masala": 125,
    "Aloo Gobi": 135,
    "Mushroom Masala": 165,
    "Kaju Masala": 195,
    "Bhindi Masala": 145
  },
  "Fried rice & noodles": {
    "Veg Fried Rice": 115,
    "Paneer Fried Rice": 155,
    "Mushroom Fried Rice": 145,
    "Schezwan Fried Rice": 135,
    "Veg Hakka Noodles": 120,
    "Schezwan Noodles": 140,
    "Paneer Noodles": 155,
    "Mushroom Noodles": 145
  },
  "Evening tiffin": {
    "Samosa": 25,
    "Masala Vadai": 20,
    "Onion Pakoda": 45,
    "Chilli Bajji": 35,
    "Banana Bajji": 35,
    "Bonda": 25,
    "Veg Cutlet": 40,
    "Pav Bhaji": 95,
    "Pani Puri": 50,
    "Bhel Puri": 55,
    "Dahi Puri": 65,
    "Masala Puri": 60,
    "Veg Sandwich": 70,
    "Grilled Cheese Sandwich": 95
  },
  "Desserts": {
    "Rava Kesari": 40,
    "Gulab Jamun (2)": 55,
    "Carrot Halwa": 65,
    "Badam Halwa": 85,
    "Rasmalai": 70,
    "Paal Payasam": 55,
    "Semiya Payasam": 50,
    "Vanilla Ice Cream": 60,
    "Chocolate Ice Cream": 70,
    "Fruit Salad": 85,
    "Fruit Salad with Ice Cream": 115,
    "Falooda": 120
  },
  "Beverages": {
    "Filter Coffee": 25,
    "Tea": 20,
    "Masala Tea": 30,
    "Ginger Tea": 25,
    "Hot Milk": 30,
    "Badam Milk": 55,
    "Rose Milk": 50,
    "Cold Coffee": 75,
    "Buttermilk": 30,
    "Sweet Lassi": 60,
    "Salt Lassi": 55,
    "Fresh Lime Juice": 45,
    "Lime Soda": 55,
    "Watermelon Juice": 65,
    "Orange Juice": 85,
    "Pineapple Juice": 75,
    "Mosambi Juice": 85,
    "Mango Milkshake": 95,
    "Chocolate Milkshake": 105,
    "Vanilla Milkshake": 95,
    "Packaged Water (1 L)": 20
  }
}

export function vegetarian(db: DB, user: User) {
  return db.transaction(() => {
    const known = db.prepare('SELECT id FROM products WHERE name=? COLLATE NOCASE')
    let added = 0
    for (const [category, dishes] of Object.entries(prices)) {
      for (const [name, rupees] of Object.entries(dishes)) {
        if (known.get(name)) continue
        saveProduct(db,user,product.parse({
          category,name,unit:'serving',price_paise:rupees*100,active:1,available:1,
          gst_percent:'10',hsn:'REVIEW',kitchen_note:'',quick_tap:0
        }))
        added++
      }
    }
    return added
  })()
}
