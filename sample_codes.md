# CodeGenius AI - Sample Code Snippets

## 1. Editor Mode - Code Execution Examples

### Python Example (Factorial Calculation)
```python
def factorial(n):
    if n == 0 or n == 1:
        return 1
    else:
        return n * factorial(n - 1)

# Test the function
print("Factorial of 5:", factorial(5))
print("Factorial of 10:", factorial(10))
```

### JavaScript Example (Array Operations)
```javascript
// Array manipulation example
const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// Filter even numbers
const evenNumbers = numbers.filter(num => num % 2 === 0);
console.log("Even numbers:", evenNumbers);

// Map to squares
const squares = numbers.map(num => num * num);
console.log("Squares:", squares);

// Reduce to sum
const sum = numbers.reduce((acc, curr) => acc + curr, 0);
console.log("Sum:", sum);
```

### Java Example (Object-Oriented Programming)
```java
public class Calculator {
    public static void main(String[] args) {
        Calculator calc = new Calculator();

        System.out.println("Addition: " + calc.add(10, 5));
        System.out.println("Subtraction: " + calc.subtract(10, 5));
        System.out.println("Multiplication: " + calc.multiply(10, 5));
        System.out.println("Division: " + calc.divide(10, 5));
    }

    public int add(int a, int b) {
        return a + b;
    }

    public int subtract(int a, int b) {
        return a - b;
    }

    public int multiply(int a, int b) {
        return a * b;
    }

    public double divide(int a, int b) {
        if (b == 0) {
            throw new IllegalArgumentException("Cannot divide by zero");
        }
        return (double) a / b;
    }
}
```

## 2. Visualizer Mode - Algorithm Visualization Examples

### Python Bubble Sort
```python
def bubble_sort(arr):
    n = len(arr)
    for i in range(n):
        for j in range(0, n-i-1):
            if arr[j] > arr[j+1]:
                arr[j], arr[j+1] = arr[j+1], arr[j]
    return arr

# Example usage
numbers = [64, 34, 25, 12, 22, 11, 90]
print("Original array:", numbers)
sorted_numbers = bubble_sort(numbers.copy())
print("Sorted array:", sorted_numbers)
```

### Python Binary Search
```python
def binary_search(arr, target):
    left, right = 0, len(arr) - 1

    while left <= right:
        mid = (left + right) // 2

        if arr[mid] == target:
            return mid
        elif arr[mid] < target:
            left = mid + 1
        else:
            right = mid - 1

    return -1

# Example usage
sorted_array = [2, 3, 4, 10, 40, 50, 60, 70]
target = 10
result = binary_search(sorted_array, target)
print(f"Element {target} found at index {result}")
```

## 3. Debugger Mode - Code with Errors

### Python Example (IndexError)
```python
def get_element_at_index(lst, index):
    # This will cause an IndexError if index is out of range
    return lst[index]

# Test cases
my_list = [1, 2, 3, 4, 5]
print(get_element_at_index(my_list, 2))  # This works
print(get_element_at_index(my_list, 10)) # This causes IndexError
```

### JavaScript Example (TypeError)
```javascript
function calculateArea(shape) {
    if (shape.type === 'circle') {
        // Missing radius property check
        return Math.PI * shape.radius * shape.radius;
    } else if (shape.type === 'rectangle') {
        return shape.width * shape.height;
    }
}

// Test cases
const circle = { type: 'circle', radius: 5 };
console.log("Circle area:", calculateArea(circle));

const rectangle = { type: 'rectangle', width: 10, height: 5 };
console.log("Rectangle area:", calculateArea(rectangle));

// This will cause TypeError
const invalidShape = { type: 'triangle' };
console.log("Triangle area:", calculateArea(invalidShape));
```

### Java Example (NullPointerException)
```java
public class UserManager {
    public static void main(String[] args) {
        UserManager manager = new UserManager();

        // This will work
        User user1 = new User("John", "john@example.com");
        manager.printUserInfo(user1);

        // This will cause NullPointerException
        User user2 = null;
        manager.printUserInfo(user2);
    }

    public void printUserInfo(User user) {
        System.out.println("Name: " + user.getName());
        System.out.println("Email: " + user.getEmail());
    }
}

class User {
    private String name;
    private String email;

    public User(String name, String email) {
        this.name = name;
        this.email = email;
    }

    public String getName() { return name; }
    public String getEmail() { return email; }
}
```

## 4. Logic Bridge Mode - Code Translation Examples

### Python to JavaScript (List Comprehension)
```python
# Python: List comprehension
numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
even_squares = [x**2 for x in numbers if x % 2 == 0]
print(even_squares)
```

*Translates to JavaScript:*
```javascript
// JavaScript equivalent
const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const evenSquares = numbers.filter(x => x % 2 === 0).map(x => x ** 2);
console.log(evenSquares);
```

### JavaScript to Python (Async/Await)
```javascript
// JavaScript: Async function
async function fetchUserData(userId) {
    try {
        const response = await fetch(`https://api.example.com/users/${userId}`);
        const userData = await response.json();
        return userData;
    } catch (error) {
        console.error('Error fetching user data:', error);
        return null;
    }
}

// Usage
fetchUserData(123).then(user => console.log(user));
```

*Translates to Python:*
```python
# Python equivalent using asyncio
import asyncio
import aiohttp

async def fetch_user_data(user_id):
    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(f'https://api.example.com/users/{user_id}') as response:
                user_data = await response.json()
                return user_data
    except Exception as error:
        print(f'Error fetching user data: {error}')
        return None

# Usage
async def main():
    user = await fetch_user_data(123)
    print(user)

asyncio.run(main())
```

## 5. Search Mode - Sample Queries

### Basic Programming Questions
- "How do I reverse a string in Python?"
- "What is the difference between let and const in JavaScript?"
- "How to implement a stack data structure in Java?"
- "Explain recursion with a factorial example"

### Code Analysis Questions
- "What does this function do?" (with code snippet)
- "How can I optimize this sorting algorithm?"
- "Why is this code not working?" (with error message)
- "How to make this code more readable?"

### Language-Specific Questions
- "Best practices for error handling in Go"
- "How to work with vectors in Rust"
- "TypeScript interfaces vs types"
- "Memory management in Java"

## 6. Interactive Code Examples (WebSocket Mode)

### Python Input/Output Example
```python
# Program that asks for user input
name = input("What is your name? ")
age = int(input("How old are you? "))

print(f"Hello {name}! You are {age} years old.")

if age < 18:
    print("You are a minor.")
elif age < 65:
    print("You are an adult.")
else:
    print("You are a senior citizen.")
```

### JavaScript Interactive Example
```javascript
// Interactive calculator
const readline = require('readline');

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
});

function askOperation() {
    rl.question('Enter operation (+, -, *, /): ', (operation) => {
        rl.question('Enter first number: ', (num1) => {
            rl.question('Enter second number: ', (num2) => {
                const a = parseFloat(num1);
                const b = parseFloat(num2);
                let result;

                switch(operation) {
                    case '+': result = a + b; break;
                    case '-': result = a - b; break;
                    case '*': result = a * b; break;
                    case '/': result = a / b; break;
                    default: console.log('Invalid operation'); return;
                }

                console.log(`Result: ${result}`);
                askOperation();
            });
        });
    });
}

askOperation();
```

## 7. Advanced Examples

### Python Data Structures
```python
# Implementing a simple graph
class Graph:
    def __init__(self):
        self.adj_list = {}

    def add_vertex(self, vertex):
        if vertex not in self.adj_list:
            self.adj_list[vertex] = []

    def add_edge(self, v1, v2):
        if v1 in self.adj_list and v2 in self.adj_list:
            self.adj_list[v1].append(v2)
            self.adj_list[v2].append(v1)  # Undirected graph

    def print_graph(self):
        for vertex in self.adj_list:
            print(f"{vertex}: {self.adj_list[vertex]}")

# Usage
g = Graph()
g.add_vertex('A')
g.add_vertex('B')
g.add_vertex('C')
g.add_edge('A', 'B')
g.add_edge('B', 'C')
g.print_graph()
```

### JavaScript Promises and Async
```javascript
// Promise-based file processing simulation
function readFile(filename) {
    return new Promise((resolve, reject) => {
        // Simulate async file reading
        setTimeout(() => {
            if (filename.endsWith('.txt')) {
                resolve(`Content of ${filename}`);
            } else {
                reject(new Error('Unsupported file type'));
            }
        }, 1000);
    });
}

function processFile(filename) {
    return readFile(filename)
        .then(content => {
            console.log('File read successfully:', content);
            return content.toUpperCase();
        })
        .then(processedContent => {
            console.log('Content processed:', processedContent);
            return processedContent;
        })
        .catch(error => {
            console.error('Error processing file:', error.message);
            return null;
        });
}

// Usage
async function main() {
    console.log('Starting file processing...');
    await processFile('example.txt');
    await processFile('example.pdf'); // This will fail
    console.log('File processing complete.');
}

main();
```

These code snippets demonstrate various programming concepts, error scenarios, and language features that can be used to showcase the capabilities of CodeGenius AI in college documentation.