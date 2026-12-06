const MENU=[];
function add(area,cat,items){items.forEach(([name,price,options])=>MENU.push({id:'p'+MENU.length,area,cat,name,price:Math.round(price*100),options:options||[]}))}
add('Kroky','Comidas rápidas',[['Pechuga a la plancha',5.35],['Hamburguesa',2.50],['Salchipapa',2],['Papicarne',2],['Papimixta',2.50]]);
add('Kroky','Pollo broaster',[['1 porción · 2 presas, papas y arroz',3.90],['½ porción · 1 presa, papas y arroz',2.35],['½ pollo · 4 presas y papas',8],['1 pollo · 8 presas y papas',15]]);
add('Kroky','Tostadas',[['Tostada con queso',.50],['Tostada con jamón',.75],['Tostada mixta',1.80]]);
add('Kroky','Postres y bebidas',[['Ensalada de frutas',2.75],['Copa de helado',1.75],['Gaseosa personal',1.10],['Gaseosa litro',2],['Agua sin gas',.80],['Jarra de jugos',2.10,['Limonada','Tamarindo']],['Jugos naturales',1.50,['Maracuyá','Naranjilla','Tomate de árbol','Mora','Fresa','Limón','Guanábana','Tamarindo','Limonfresa']]]);
add('Fortaleza','Picadas',[['Bandeja de papas Nitro',5.50],['Strips de pollo',5],['Deditos de pollo',5],['Nachos Fortaleza',5],['Nachos Nitro',5],['Especialidad de picada',8]]);
add('Fortaleza','Hamburguesas',[['Hamburguesa ranchera',6.50],['Hamburguesa barbacoa',5],['Hamburguesa hawaiana',5],['Hamburguesa volcán Fortaleza',5],['Hamburguesa de pollo',6],['Hamburguesa mega volcán Fortaleza',7.50]]);
const flavors=['BBQ','BBQ Honey','BBQ Nitro','Miel y mostaza','Miel y maracuyá','Búfalo picante','Mango jalapeño','Tamarindo','Limón pimienta','Teriyaki','Jack Daniels','Las norteñas'];
add('Fortaleza','Alitas',[[ 'Alitas · 6 unidades',5,flavors],['Alitas · 12 unidades',9,flavors],['Alitas · 20 unidades',14,flavors]]);
add('Fortaleza','Especiales',[['Pollo en salsa de champiñones',6],['Lomo de res salteado con lechos de verduras',6,['Poco picante','Medio','Extrapicante']],['Chuleta ahumada en salsa de la casa',6.5,['Limón pimienta','BBQ','Jack Daniels','Búfalo','Mostaza','Mango jalapeño']],['Costilla de cerdo en su salsa',7,['Jack Daniels','Búfalo','BBQ','Picante poco','Picante medio','Extrapicante']]]);
add('Fortaleza','Steak',[['Tomahawk',15],['Picaña',12],['Bife de chorizo',11],['Ribeye steak',10]]);
for(const [name,m,g] of [['Margarita',6,10],['Hawaiana',7,12],['Tropical',8,14],['Campestre',8,14],['Fortaleza',8,14],['Chicken-Irish Red',8,14],['Diablo',8,14],['Fortaleza 2.0',9,15]])add('Fortaleza','Pizzas',[[ 'Pizza '+name+' · mediana',m],['Pizza '+name+' · grande',g]]);
add('Fortaleza','Pizzas',[['Ingrediente adicional · mediana',1,['Pollo','Carne','Salami','Jamón','Champiñones']],['Ingrediente adicional · grande',2,['Pollo','Carne','Salami','Jamón','Champiñones']]]);
add('Fortaleza','Lasañas',[['Lasaña pollo con champiñón',7],['Lasaña de carnes rojas',8],['Lasaña mixta',10]]);
add('Fortaleza','Ensaladas',[['Ensalada vegetariana',4],['Ensalada Fortaleza',4],['Ensalada César',5.5]]);
add('Fortaleza','Cervezas',[['Cerveza · 350 ml',3.5,['Extra Golden','Irish Red','Cocoa Stout','Honey','Chupa Cabras','CIPA','Bruja','Nitro']],['Cerveza · 700 ml',6,['Extra Golden','Irish Red','Cocoa Stout','Honey','Chupa Cabras','CIPA','Bruja','Nitro']],['Cerveza · 1000 ml',7.5,['Extra Golden','Irish Red','Cocoa Stout','Honey','Chupa Cabras','CIPA','Bruja','Nitro']]]);
add('Fortaleza','Bebidas',[['Vino caliente · 1 litro',13.5],['Vino caliente · copa',4.5],['Cata de cervezas · 4 copas',6.5],['Botella de agua',1],['Gaseosas',1],['Jugos naturales',1.5],['Vino tinto importado · botella',20],['Copa de vino tinto',4],['Café Juan Valdez',1.5],['Aromática',1.25],['Limonada',2.5,['Coco','Cereza','Fresa','Hierbabuena']]]);

// Los productos nuevos van siempre al final para no cambiar los códigos anteriores.
add('Kroky','Postres y bebidas',[['Fuze Tea',1.10]]);
